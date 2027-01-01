import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import { EXIT_FAILURE, EXIT_SUCCESS } from '@ai-swfactory-oss/process'

import { type Command, type CommandInputs, filledInputs, type InputValues, readInputs } from './command'
import {
  type CommandExit,
  type CommandFailure,
  defectExitOf,
  type Ending,
  EXIT_BROKEN_PIPE,
  failed,
  failureEnding,
  type Printing,
  refused,
  type StreamForm,
  usageExitOf,
} from './ending'
import { jsonLine, type NotJson } from './json'
import type { Printer } from './printer'
import type { ReadStdin } from './stdin'

export type StreamFormOf<T> = unknown extends T ? StreamForm : [T] extends [string] ? StreamForm : Exclude<StreamForm, 'line-stream'>

export interface StreamDefinition<I extends CommandInputs, T, F extends CommandFailure> {
  readonly words: readonly string[]
  readonly input: I
  readonly output: StreamFormOf<T>
  readonly exits: readonly CommandExit<F['kind']>[]
}

export type DefineStreamCommand<Sdk> = <const I extends CommandInputs, T, F extends CommandFailure>(
  definition: StreamDefinition<I, T, F>,
  run: (sdk: Sdk, input: InputValues<I>) => AsyncIterable<Result<T, F>>,
) => Command<Sdk>

interface NotALine {
  readonly kind: 'not-a-line'
}

const itemText = (form: StreamForm, item: unknown): Result<string, NotALine | NotJson> => {
  switch (form) {
    case 'line-stream':
      return typeof item === 'string' ? ok(`${item}\n`) : err({ kind: 'not-a-line' })
    case 'json-stream':
      return jsonLine(item)
  }
}

const unprintedMessage = (error: NotALine | NotJson): string => {
  switch (error.kind) {
    case 'not-a-line':
      return 'an item of the line stream is not a string'
    case 'not-json':
      return 'an item of the json stream cannot be written as JSON'
  }
}

const printItems = async <T, F extends CommandFailure>(
  printer: Printer,
  form: StreamForm,
  printing: Printing,
  exits: readonly CommandExit<string>[],
  items: AsyncIterable<Result<T, F>>,
): Promise<Ending> => {
  for await (const item of items) {
    if (!item.ok) return failureEnding(form, printing, exits, item.error)
    const text = itemText(printing === 'json' ? 'json-stream' : form, item.value)
    if (!text.ok) return failed(printing, defectExitOf(exits), { kind: text.error.kind, message: unprintedMessage(text.error) })
    const outcome = await printer.print('stdout', text.value)
    if (outcome.kind === 'closed') return { kind: 'stopped', text: '', exitCode: EXIT_BROKEN_PIPE }
    if (outcome.kind !== 'written') return { kind: 'stopped', text: '', exitCode: EXIT_FAILURE }
  }
  return { kind: 'result', text: '', exitCode: EXIT_SUCCESS }
}

export const createStreamCommand =
  <Sdk>(printer: Printer, flags: readonly string[]): DefineStreamCommand<Sdk> =>
  (definition, run) => ({
    words: definition.words,
    usageExit: usageExitOf(definition.exits),
    defectExit: defectExitOf(definition.exits),
    prepare: (words, env) => {
      const read = readInputs(definition, words, env, flags)
      if (!read.ok) return read
      return ok(async (sdk: Sdk, printing: Printing, readStdin: ReadStdin) => {
        const input = await filledInputs(definition.input, read.value, readStdin)
        if (!input.ok) return refused(printing, usageExitOf(definition.exits), input.error)
        return printItems(printer, definition.output, printing, definition.exits, run(sdk, input.value))
      })
    },
  })
