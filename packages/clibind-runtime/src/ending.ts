import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import { EXIT_FAILURE, EXIT_SUCCESS, type ExitCode, exitCodeOf } from '@ai-swfactory-oss/process'

import type { CheckedFailureCode } from './failure-code'
import { firstOf } from './found'
import { jsonLine, jsonValue, type NotJson } from './json'
import { type NotText, type TextForm, textOf } from './text-form'

export interface CommandFailure {
  readonly kind: string
  readonly message: string
}

export type OutputForm = 'json' | 'lines' | 'exit-code' | TextForm

export type StreamForm = 'line-stream' | 'json-stream'

export type Printing = 'declared' | 'json'

export type OutputFormOf<T> = unknown extends T ? OutputForm : [T] extends [readonly string[]] ? OutputForm : Exclude<OutputForm, 'lines'>

export interface Ending {
  readonly kind: 'result' | 'stopped'
  readonly text: string
  readonly exitCode: ExitCode
}

export interface FailureExit<K extends string> {
  readonly kind: K
  readonly code: CheckedFailureCode
}

interface NotLines {
  readonly kind: 'not-lines'
}

const exitCodeOr = (value: number, otherwise: ExitCode): ExitCode => {
  const checked = exitCodeOf(value)
  return checked.ok ? checked.value : otherwise
}

const EXIT_USAGE = exitCodeOr(64, EXIT_FAILURE)

export const EXIT_BROKEN_PIPE = exitCodeOr(141, EXIT_FAILURE)

export const printed = (text: string): Ending => ({ kind: 'result', text, exitCode: EXIT_SUCCESS })

const stoppedText = (printing: Printing, failure: CommandFailure): string => {
  const json = jsonLine({ error: failure })
  return printing === 'json' && json.ok ? json.value : `${failure.message}\n`
}

export const failed = (printing: Printing, { kind, message }: CommandFailure): Ending => ({
  kind: 'stopped',
  text: stoppedText(printing, { kind, message }),
  exitCode: EXIT_FAILURE,
})

export const usageHelp = (text: string): Ending => ({ kind: 'stopped', text, exitCode: EXIT_USAGE })

export const usageEnding = (printing: Printing, { kind, message }: CommandFailure): Ending =>
  usageHelp(stoppedText(printing, { kind, message }))

const linesText = (value: unknown): Result<string, NotLines> => {
  if (!Array.isArray(value)) return err({ kind: 'not-lines' })
  const items: readonly unknown[] = value
  const lines: string[] = []
  for (const item of items) {
    if (typeof item !== 'string') return err({ kind: 'not-lines' })
    lines.push(`${item}\n`)
  }
  return ok(lines.join(''))
}

const writtenText = (form: TextForm, value: unknown): Result<string, NotJson | NotText> => {
  const data = jsonValue(value)
  return data.ok ? textOf(form, data.value) : data
}

const resultText = (form: OutputForm, value: unknown): Result<string, NotLines | NotJson | NotText> => {
  if (typeof form !== 'string') return writtenText(form, value)
  switch (form) {
    case 'json':
      return jsonLine(value)
    case 'lines':
      return linesText(value)
    case 'exit-code':
      return ok('')
  }
}

const unprintedMessage = (error: NotLines | NotJson | NotText): string => {
  switch (error.kind) {
    case 'not-lines':
      return 'the lines result is not a list of strings'
    case 'not-json':
      return 'the result cannot be written as JSON'
    case 'not-text':
      return 'the text result does not have the fields of its lines'
  }
}

const printedForm = (form: OutputForm, printing: Printing): OutputForm => (printing === 'json' && form !== 'exit-code' ? 'json' : form)

export const successEnding = <T>(form: OutputFormOf<T>, printing: Printing, value: T): Ending => {
  const text = resultText(printedForm(form, printing), value)
  return text.ok ? printed(text.value) : failed(printing, { kind: text.error.kind, message: unprintedMessage(text.error) })
}

const declaredCode = (exits: readonly FailureExit<string>[], kind: string): ExitCode => {
  const exit = firstOf(exits.filter(declared => declared.kind === kind))
  if (exit.kind === 'not-found' || exit.value.code.kind === 'invalid-failure-code') return EXIT_FAILURE
  return exitCodeOr(exit.value.code.failureCode, EXIT_FAILURE)
}

const failurePrinting = (form: OutputForm | StreamForm, printing: Printing): Printing =>
  form === 'json' || form === 'json-stream' ? 'json' : printing

export const failureEnding = (
  form: OutputForm | StreamForm,
  printing: Printing,
  exits: readonly FailureExit<string>[],
  failure: CommandFailure,
): Ending => ({
  kind: 'stopped',
  text: stoppedText(failurePrinting(form, printing), failure),
  exitCode: declaredCode(exits, failure.kind),
})
