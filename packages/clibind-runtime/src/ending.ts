import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import { type AttachedEnding, EXIT_FAILURE, EXIT_SUCCESS, type ExitCode, exitCodeOf } from '@ai-swfactory-oss/process'

import { attachedEndingOf, signalCodeOf } from './child-ending'
import type { CheckedFailureCode } from './failure-code'
import { firstOf } from './found'
import { jsonLine, jsonValue, type NotJson } from './json'
import { fieldText, type NotText, type TextForm, textOf } from './text-form'
import { type UsageError, usageMessage } from './usage'

export interface CommandFailure {
  readonly kind: string
  readonly message: string
}

type PrintedForm = 'json' | 'lines' | 'exit-code' | TextForm

export type OutputForm = PrintedForm | 'child-ending'

export type StreamForm = 'line-stream' | 'json-stream'

export type Printing = 'declared' | 'json'

export type OutputFormOf<T> = unknown extends T
  ? OutputForm
  : Exclude<OutputForm, ([T] extends [readonly string[]] ? never : 'lines') | ([T] extends [AttachedEnding] ? never : 'child-ending')>

export type Ending =
  | { readonly kind: 'result' | 'stopped'; readonly text: string; readonly exitCode: ExitCode }
  | { readonly kind: 'signalled'; readonly text: ''; readonly exitCode: ExitCode; readonly signal: string }

export interface FailureExit<K extends string> {
  readonly kind: K
  readonly code: CheckedFailureCode
}

export interface ResultExit {
  readonly on: 'result'
  readonly field: readonly string[]
  readonly value: string
  readonly code: CheckedFailureCode
}

export interface StopExit {
  readonly on: 'usage' | 'defect'
  readonly code: CheckedFailureCode
}

export type CommandExit<K extends string> = FailureExit<K> | ResultExit | StopExit

interface NotLines {
  readonly kind: 'not-lines'
}

const exitCodeOr = (value: number, otherwise: ExitCode): ExitCode => {
  const checked = exitCodeOf(value)
  return checked.ok ? checked.value : otherwise
}

export const EXIT_USAGE = exitCodeOr(64, EXIT_FAILURE)

export const EXIT_BROKEN_PIPE = exitCodeOr(141, EXIT_FAILURE)

export const EXIT_INTERRUPTED = exitCodeOr(130, EXIT_FAILURE)

export const EXIT_TERMINATED = exitCodeOr(143, EXIT_FAILURE)

const codeOr = (exits: readonly CommandExit<string>[], otherwise: ExitCode): ExitCode => {
  const exit = firstOf(exits)
  return exit.kind === 'found' && exit.value.code.kind === 'failure-code' ? exitCodeOr(exit.value.code.failureCode, otherwise) : otherwise
}

export const usageExitOf = (exits: readonly CommandExit<string>[]): ExitCode =>
  codeOr(
    exits.filter(exit => 'on' in exit && exit.on === 'usage'),
    EXIT_USAGE,
  )

export const defectExitOf = (exits: readonly CommandExit<string>[]): ExitCode =>
  codeOr(
    exits.filter(exit => 'on' in exit && exit.on === 'defect'),
    EXIT_FAILURE,
  )

export const printed = (text: string): Ending => ({ kind: 'result', text, exitCode: EXIT_SUCCESS })

const stoppedText = (printing: Printing, failure: CommandFailure): string => {
  const json = jsonLine({ error: failure })
  return printing === 'json' && json.ok ? json.value : `${failure.message}\n`
}

export const failed = (printing: Printing, exitCode: ExitCode, { kind, message }: CommandFailure): Ending => ({
  kind: 'stopped',
  text: stoppedText(printing, { kind, message }),
  exitCode,
})

export const refused = (printing: Printing, exitCode: ExitCode, error: UsageError): Ending =>
  failed(printing, exitCode, { kind: error.kind, message: usageMessage(error) })

export const usageHelp = (text: string): Ending => ({ kind: 'stopped', text, exitCode: EXIT_USAGE })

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

const resultText = (form: PrintedForm, value: unknown): Result<string, NotLines | NotJson | NotText> => {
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

const printedForm = (form: PrintedForm, printing: Printing): PrintedForm => (printing === 'json' && form !== 'exit-code' ? 'json' : form)

const resultExit = (form: PrintedForm, exits: readonly CommandExit<string>[], value: unknown): ExitCode => {
  const coded = exits.flatMap(exit => ('on' in exit && exit.on === 'result' ? [exit] : []))
  const data = jsonValue(value)
  const listed = coded.filter(exit => {
    const text = data.ok ? fieldText(data.value, exit.field) : data
    return text.ok && text.value === exit.value
  })
  return codeOr(listed, form === 'exit-code' && data.ok && data.value === false ? EXIT_FAILURE : EXIT_SUCCESS)
}

const childEnding = (printing: Printing, defectExit: ExitCode, value: unknown): Ending => {
  const ended = attachedEndingOf(value)
  if (!ended.ok) return failed(printing, defectExit, { kind: ended.error.kind, message: 'the result does not say how the child ended' })
  return ended.value.kind === 'exited'
    ? { kind: 'result', text: '', exitCode: exitCodeOr(ended.value.exitCode, defectExit) }
    : {
        kind: 'signalled',
        text: '',
        exitCode: exitCodeOr(signalCodeOf(ended.value.signal, defectExit), defectExit),
        signal: ended.value.signal,
      }
}

export const successEnding = <T>(form: OutputFormOf<T>, printing: Printing, exits: readonly CommandExit<string>[], value: T): Ending => {
  const declared: OutputForm = form
  if (declared === 'child-ending') return childEnding(printing, defectExitOf(exits), value)
  const coded = exits.some(exit => 'on' in exit && exit.on === 'result')
  const data = coded ? jsonValue(value) : ok(null)
  const text = data.ok ? resultText(printedForm(declared, printing), value) : data
  return text.ok
    ? { kind: 'result', text: text.value, exitCode: resultExit(declared, exits, value) }
    : failed(printing, defectExitOf(exits), { kind: text.error.kind, message: unprintedMessage(text.error) })
}

const declaredCode = (exits: readonly CommandExit<string>[], kind: string): ExitCode =>
  codeOr(
    exits.filter(exit => !('on' in exit) && exit.kind === kind),
    EXIT_FAILURE,
  )

const failurePrinting = (form: OutputForm | StreamForm, printing: Printing): Printing =>
  form === 'json' || form === 'json-stream' ? 'json' : printing

export const failureEnding = (
  form: OutputForm | StreamForm,
  printing: Printing,
  exits: readonly CommandExit<string>[],
  failure: CommandFailure,
): Ending => ({
  kind: 'stopped',
  text: stoppedText(failurePrinting(form, printing), failure),
  exitCode: declaredCode(exits, failure.kind),
})
