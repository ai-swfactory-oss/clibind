import type { Clock } from '@ai-swfactory-oss/clock'
import type { Files } from '@ai-swfactory-oss/files'
import { fromPromise, mapErr, type Result } from '@ai-swfactory-oss/fp'
import { EXIT_FAILURE, EXIT_SUCCESS, type ExitCode, type OwnProcess } from '@ai-swfactory-oss/process'
import type { Terminal, TerminalStream } from '@ai-swfactory-oss/terminal'

import { type Closed, type CloseSdk, createClosing } from './closing'
import { type Command, commandFor, createCommand, type DefineCommand } from './command'
import {
  type CommandFailure,
  type Ending,
  EXIT_BROKEN_PIPE,
  EXIT_USAGE,
  failed,
  printed,
  type Printing,
  refused,
  usageHelp,
} from './ending'
import { firstOf, type Found } from './found'
import { type ConfigOf, type GlobalInputs, isGlobalFlag, readGlobals } from './globals'
import { helpText } from './help'
import type { Env } from './input-source'
import { createInterruption, type Interruption, type StopSignal } from './interruption'
import { type JsonSwitch, readJsonSwitch } from './json-switch'
import { withinLimit } from './limit'
import { type OpenCliTemplate, openCliText } from './opencli'
import { createOwnVersionReader, type OwnVersion, type OwnVersionRequest } from './own-version'
import type { GivenOrAbsent } from './presence'
import { createPrinter, type Printer, type PrintOutcome } from './printer'
import { createProgress, type Report } from './progress'
import { flagsOfAll, readArgv } from './read-argv'
import { flagNameOf } from './shown-word'
import type { ReadStdin } from './stdin'
import { createStreamCommand, type DefineStreamCommand } from './stream-command'
import { createTurns } from './turns'
import { refusalOf, strayWordError, unknownCommand } from './unmatched'
import type { CommandUsageError, UsageError } from './usage'

export interface ClibindRuntimePorts {
  readonly terminal: Terminal
  readonly process: OwnProcess
  readonly files: Files
  readonly clock: Clock
}

export interface ClibindRuntimeOptions {
  readonly ports: ClibindRuntimePorts
}

export interface MainInput<G extends GlobalInputs> {
  readonly argv: readonly string[]
  readonly env: Env
  readonly versionFrom: OwnVersionRequest
  readonly opencli: OpenCliTemplate
  readonly globals: G
  readonly jsonSwitch: GivenOrAbsent<JsonSwitch>
}

export type CreateSdk<G extends GlobalInputs, Sdk, F extends CommandFailure> = (
  config: ConfigOf<G>,
  report: Report,
  stopSignal: StopSignal,
) => Result<Sdk, F>

export type CommandArgument<Sdk> = (command: DefineCommand<Sdk>, stream: DefineStreamCommand<Sdk>) => Command<Sdk>

export interface ClibindRuntime {
  readonly main: <const G extends GlobalInputs, Sdk, F extends CommandFailure>(
    input: MainInput<G>,
    createSdk: CreateSdk<G, Sdk, F>,
    ...commands: readonly CommandArgument<Sdk>[]
  ) => Promise<void>
}

interface PrintingRead {
  readonly printing: Printing
  readonly hasValue: boolean
  readonly words: readonly string[]
}

interface Defect {
  readonly kind: 'defect'
  readonly message: string
}

const DEFECT: Defect = { kind: 'defect', message: 'the command stopped on an unexpected error' }

const openCliEnding = (opencli: OpenCliTemplate, version: string): Ending => {
  const text = openCliText(opencli, version)
  return text.ok
    ? printed(text.value)
    : failed('declared', EXIT_FAILURE, { kind: text.error.kind, message: 'the OpenCLI document cannot be written as JSON' })
}

const versioned = (version: OwnVersion, endingOf: (version: string) => Ending): Ending =>
  version.kind === 'found'
    ? endingOf(version.version)
    : failed('declared', EXIT_FAILURE, { kind: 'no-version', message: "the cli's own package.json has no version" })

const runtimeEnding = async (
  files: Files,
  argv: readonly string[],
  versionFrom: OwnVersionRequest,
  opencli: OpenCliTemplate,
): Promise<Found<Ending>> => {
  const { others } = readArgv(opencli.command, argv)
  if (others.includes('--help') || others.includes('-h')) return { kind: 'found', value: printed(helpText(opencli, argv)) }
  const wantsVersion = others.includes('--version')
  if (!wantsVersion && !others.includes('--opencli')) return { kind: 'not-found' }
  const version = await createOwnVersionReader({ ports: { files } }).read(versionFrom)
  return { kind: 'found', value: versioned(version, text => (wantsVersion ? printed(`${text}\n`) : openCliEnding(opencli, text))) }
}

const isComplete = (opencli: OpenCliTemplate, words: readonly string[]): boolean => readArgv(opencli.command, words).others.length === 0

const unmatchedError = (opencli: OpenCliTemplate, globals: GlobalInputs, words: readonly string[]): UsageError => {
  const misplaced = firstOf(words.filter((word, index) => isGlobalFlag(globals, word) && isComplete(opencli, words.slice(0, index))))
  return misplaced.kind === 'found'
    ? { kind: 'misplaced-global-option', word: flagNameOf(misplaced.value) }
    : unknownCommand(opencli.command, words, flagsOfAll(opencli.command))
}

const unmatchedEnding = ({ opencli, globals }: MainInput<GlobalInputs>, { printing, words }: Omit<PrintingRead, 'hasValue'>): Ending => {
  if (!isComplete(opencli, words)) return refused(printing, EXIT_USAGE, unmatchedError(opencli, globals, words))
  return printing === 'json' ? refused(printing, EXIT_USAGE, { kind: 'missing-command', words }) : usageHelp(helpText(opencli, words))
}

const isMistyped = (command: readonly string[], words: readonly string[]): boolean =>
  command.length === 0 && words.slice(0, 1).some(word => !word.startsWith('-'))

const isOfWholeCli = ({ kind }: UsageError): boolean => kind === 'unknown-command' || kind === 'option-before-command'

const placed =
  ({ globals, opencli }: MainInput<GlobalInputs>, command: readonly string[], words: readonly string[]) =>
  (error: CommandUsageError): UsageError => {
    const { read, refused } = refusalOf(opencli.command, words, error)
    const isStray = error.kind === 'unexpected-arguments' || read.some(word => !word.startsWith('-'))
    if (command.length === 0 && isStray) return strayWordError(opencli.command, words)
    return refused.kind === 'found' && isGlobalFlag(globals, refused.value)
      ? { kind: 'misplaced-global-option', word: flagNameOf(refused.value) }
      : error
  }

const readPrinting = ({ argv, opencli, jsonSwitch }: MainInput<GlobalInputs>): PrintingRead =>
  jsonSwitch.kind === 'absent'
    ? { printing: 'declared', hasValue: false, words: argv }
    : readJsonSwitch(opencli.command, jsonSwitch.value.flag, argv)

interface Stdin {
  readonly read: ReadStdin
  readonly isReading: () => boolean
}

const NEVER: Promise<never> = Promise.race([])

const createStdin = (terminal: Terminal, isInterrupted: () => boolean): Stdin => {
  let isReading = false
  return {
    read: async () => {
      isReading = true
      const text = await terminal.readAll()
      if (isInterrupted()) return NEVER
      isReading = false
      return text
    },
    isReading: () => isReading,
  }
}

const run = async <G extends GlobalInputs, Sdk, F extends CommandFailure>(
  { files }: ClibindRuntimePorts,
  input: MainInput<G>,
  { printing, hasValue, words }: PrintingRead,
  createSdk: CreateSdk<G, Sdk, F>,
  commands: readonly CommandArgument<Sdk>[],
  report: Report,
  printer: Printer,
  interruption: Interruption,
  stdin: Stdin,
  opened: (sdk: Sdk, defectExit: ExitCode) => void,
): Promise<Ending> => {
  const answered = await runtimeEnding(files, words, input.versionFrom, input.opencli)
  if (answered.kind === 'found') return answered.value
  const flags = flagsOfAll(input.opencli.command)
  const { config, rest } = readGlobals(input.globals, words, input.env, flags)
  const stream = createStreamCommand<Sdk>(printer, flags)
  const single: DefineCommand<Sdk> = (definition, call) =>
    createCommand(
      definition,
      (sdk, values) => {
        if (definition.output === 'child-ending') interruption.childStarts()
        return call(sdk, values)
      },
      flags,
    )
  const matched = commandFor(
    commands.map(define => define(single, stream)),
    rest,
  )
  const isUnmatched = matched.kind === 'not-found' || isMistyped(matched.value.words, rest)
  if (hasValue && input.jsonSwitch.kind === 'given') {
    const error: UsageError = { kind: 'global-switch-with-value', flag: input.jsonSwitch.value.flag }
    return refused(printing, isUnmatched ? EXIT_USAGE : matched.value.usageExit, error)
  }
  if (isUnmatched) return unmatchedEnding(input, { printing, words: rest })
  const command = matched.value
  const called = async (): Promise<Ending> => {
    const call = mapErr(placed(input, command.words, rest))(command.prepare(rest.slice(command.words.length), input.env))
    if (!call.ok) return refused(printing, isOfWholeCli(call.error) ? EXIT_USAGE : command.usageExit, call.error)
    if (!config.ok) return refused(printing, command.usageExit, config.error)
    const sdk = createSdk(config.value, report, interruption.stopSignal)
    if (!sdk.ok) return failed(printing, command.usageExit, sdk.error)
    opened(sdk.value, command.defectExit)
    return call.value(sdk.value, printing, stdin.read)
  }
  const ended = await fromPromise(called(), (): Defect => DEFECT)
  return ended.ok ? ended.value : failed(printing, command.defectExit, ended.error)
}

const streamOf = (ending: Ending): TerminalStream => (ending.kind === 'result' ? 'stdout' : 'stderr')

type Print = (stream: TerminalStream, text: string) => Promise<PrintOutcome>

const written = async (print: Print, ending: Ending): Promise<ExitCode> => {
  if (ending.text === '') return ending.exitCode
  const outcome = await print(streamOf(ending), ending.text)
  switch (outcome.kind) {
    case 'written':
      return ending.exitCode
    case 'closed':
      return ending.kind === 'result' ? EXIT_BROKEN_PIPE : ending.exitCode
    case 'failed':
    case 'interrupted':
      return EXIT_FAILURE
  }
}

const signalOf = (ending: Ending): Found<string> =>
  ending.kind === 'signalled' ? { kind: 'found', value: ending.signal } : { kind: 'not-found' }

const isSuccess = (ending: Ending, exitCode: ExitCode): boolean => ending.kind === 'result' && exitCode === EXIT_SUCCESS

export const endProcess = async (process: OwnProcess, exitCode: ExitCode): Promise<void> => {
  process.setExitCode(exitCode)
  await process.end(exitCode)
}

interface Finished {
  readonly kind: 'finished'
  readonly isSuccess: boolean
  readonly exitCode: ExitCode
  readonly signal: Found<string>
}

const LEFT_BEHIND: CommandFailure = { kind: 'stop-timed-out', message: 'the command did not stop within 5 seconds' }

const closesNothing = (): Promise<Closed> => Promise.resolve({ kind: 'closed' })

export const createClosingMain =
  ({ ports }: ClibindRuntimeOptions) =>
  async <const G extends GlobalInputs, Sdk, F extends CommandFailure>(
    input: MainInput<G>,
    createSdk: CreateSdk<G, Sdk, F>,
    closeSdk: GivenOrAbsent<CloseSdk<Sdk>>,
    commands: readonly CommandArgument<Sdk>[],
  ): Promise<void> => {
    const progress = createProgress(ports.terminal)
    const interruption = createInterruption(ports)
    const turns = createTurns(ports.clock, interruption.canInterrupt)
    const printer = createPrinter(ports.terminal, turns, interruption.isInterrupted)
    const stdin = createStdin(ports.terminal, interruption.isInterrupted)
    const closing = createClosing(ports.clock, closeSdk.kind === 'given' ? closeSdk.value : closesNothing)
    const read = readPrinting(input)
    const opened = (sdk: Sdk, defectExit: ExitCode): void => {
      closing.opened(sdk, defectExit)
      if (interruption.canStop() || closeSdk.kind === 'given') interruption.listen()
    }
    const command = async (): Promise<Finished> => {
      const ended = await fromPromise(
        run(ports, input, read, createSdk, commands, progress.report, printer, interruption, stdin, opened),
        (): Defect => DEFECT,
      )
      const ending = ended.ok ? ended.value : failed(read.printing, EXIT_FAILURE, ended.error)
      await progress.settled()
      await turns.settled()
      const exitCode = await written(printer.print, ending)
      if (ending.text !== '') await turns.settled()
      interruption.finished()
      return { kind: 'finished', isSuccess: isSuccess(ending, exitCode), exitCode, signal: signalOf(ending) }
    }
    const close = async (): Promise<Found<ExitCode>> => {
      const closed = await closing.close()
      await progress.settled()
      if (closed.kind === 'closed') return { kind: 'not-found' }
      await written(ports.terminal.write, failed(read.printing, closed.exitCode, closed.failure))
      return { kind: 'found', value: closed.exitCode }
    }
    const completed = async (): Promise<void> => {
      const running = command()
      const outcome = await Promise.race([running, interruption.interrupted])
      if (outcome.kind === 'finished') {
        const failedClose = await close()
        if (outcome.signal.kind === 'found') return interruption.endAs(outcome.signal.value, outcome.exitCode)
        return interruption.end(failedClose.kind === 'found' && outcome.isSuccess ? failedClose.value : outcome.exitCode)
      }
      if (interruption.canStop() && !stdin.isReading()) {
        const stopped = await withinLimit(ports.clock, () => running)
        if (stopped.kind === 'late') await written(ports.terminal.write, failed(read.printing, EXIT_FAILURE, LEFT_BEHIND))
      }
      await close()
      return interruption.endBy(outcome.signal)
    }
    await Promise.race([completed(), interruption.endedAtOnce])
  }

export const createClibindRuntime = (options: ClibindRuntimeOptions): ClibindRuntime => ({
  main: (input, createSdk, ...commands) => createClosingMain(options)(input, createSdk, { kind: 'absent' }, commands),
})
