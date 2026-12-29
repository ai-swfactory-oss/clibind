import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import { EXIT_FAILURE, EXIT_SUCCESS, type ExitCode, exitCodeOf } from '@ai-swfactory-oss/process'

import type { CheckedFailureCode } from './failure-code'
import { firstOf } from './found'
import { jsonLine, type NotJson } from './json'

export interface CommandFailure {
  readonly kind: string
  readonly message: string
}

export type OutputForm = 'json' | 'lines' | 'exit-code'

export type StreamForm = 'line-stream' | 'json-stream'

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

export const failed = (message: string): Ending => ({ kind: 'stopped', text: `${message}\n`, exitCode: EXIT_FAILURE })

export const usageHelp = (text: string): Ending => ({ kind: 'stopped', text, exitCode: EXIT_USAGE })

export const usageEnding = (message: string): Ending => usageHelp(`${message}\n`)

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

const resultText = (form: OutputForm, value: unknown): Result<string, NotLines | NotJson> => {
  switch (form) {
    case 'json':
      return jsonLine(value)
    case 'lines':
      return linesText(value)
    case 'exit-code':
      return ok('')
  }
}

const unprintedMessage = (error: NotLines | NotJson): string => {
  switch (error.kind) {
    case 'not-lines':
      return 'the lines result is not a list of strings'
    case 'not-json':
      return 'the json result cannot be written as JSON'
  }
}

export const successEnding = <T>(form: OutputFormOf<T>, value: T): Ending => {
  const text = resultText(form, value)
  return text.ok ? printed(text.value) : failed(unprintedMessage(text.error))
}

const declaredCode = (exits: readonly FailureExit<string>[], kind: string): ExitCode => {
  const exit = firstOf(exits.filter(declared => declared.kind === kind))
  if (exit.kind === 'not-found' || exit.value.code.kind === 'invalid-failure-code') return EXIT_FAILURE
  return exitCodeOr(exit.value.code.failureCode, EXIT_FAILURE)
}

const failureText = (form: OutputForm | StreamForm, failure: CommandFailure): string => {
  const json = jsonLine({ error: failure })
  return (form === 'json' || form === 'json-stream') && json.ok ? json.value : `${failure.message}\n`
}

export const failureEnding = (form: OutputForm | StreamForm, exits: readonly FailureExit<string>[], failure: CommandFailure): Ending => ({
  kind: 'stopped',
  text: failureText(form, failure),
  exitCode: declaredCode(exits, failure.kind),
})
