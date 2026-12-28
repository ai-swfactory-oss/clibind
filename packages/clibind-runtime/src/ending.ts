import { EXIT_FAILURE, EXIT_SUCCESS, type ExitCode, exitCodeOf } from '@ai-swfactory-oss/process'
import type { Terminal, TerminalStream } from '@ai-swfactory-oss/terminal'

import type { CheckedFailureCode } from './failure-code'

export interface CommandFailure {
  readonly kind: string
  readonly message: string
}

export type OutputForm = 'json' | 'lines' | 'exit-code'

export interface Ending {
  readonly stream: TerminalStream
  readonly text: string
  readonly exitCode: ExitCode
}

const exitCode = (value: number): ExitCode => {
  const checked = exitCodeOf(value)
  return checked.kind === 'exit-code' ? checked.exitCode : EXIT_FAILURE
}

const EXIT_USAGE = exitCode(64)

const EXIT_BROKEN_PIPE = exitCode(141)

export const printed = (text: string): Ending => ({ stream: 'stdout', text, exitCode: EXIT_SUCCESS })

export const failed = (message: string): Ending => ({ stream: 'stderr', text: `${message}\n`, exitCode: EXIT_FAILURE })

export const usageError = (message: string): Ending => ({ stream: 'stderr', text: `${message}\n`, exitCode: EXIT_USAGE })

export const DEFECT: Ending = failed('the command stopped on an unexpected error')

const isLines = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.every((line: unknown) => typeof line === 'string')

export const successEnding = (form: OutputForm, value: unknown): Ending => {
  switch (form) {
    case 'json':
      return printed(`${JSON.stringify(value ?? null)}\n`)
    case 'lines':
      return isLines(value) ? printed(value.map(line => `${line}\n`).join('')) : failed('the lines result is not a list of strings')
    case 'exit-code':
      return printed('')
  }
}

type DeclaredExits = ReadonlyMap<string, CheckedFailureCode | undefined>

const declaredCode = (exits: DeclaredExits, kind: string): ExitCode => {
  const declared = exits.get(kind)
  return declared?.kind === 'failure-code' ? exitCode(declared.failureCode) : EXIT_FAILURE
}

export const failureEnding = (form: OutputForm, exits: DeclaredExits, failure: CommandFailure): Ending => ({
  stream: 'stderr',
  text: form === 'json' ? `${JSON.stringify({ error: failure })}\n` : `${failure.message}\n`,
  exitCode: declaredCode(exits, failure.kind),
})

export const written = async (terminal: Terminal, ending: Ending): Promise<ExitCode> => {
  if (ending.text === '') return ending.exitCode
  const outcome = await terminal.write(ending.stream, ending.text)
  return outcome.kind === 'closed' && ending.stream === 'stdout' ? EXIT_BROKEN_PIPE : ending.exitCode
}
