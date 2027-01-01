import type { Files } from '@ai-swfactory-oss/files'
import { fromPromise, mapErr, type Result } from '@ai-swfactory-oss/fp'
import { EXIT_FAILURE, type ExitCode, type OwnProcess } from '@ai-swfactory-oss/process'
import type { Terminal, TerminalStream } from '@ai-swfactory-oss/terminal'

import { type Command, commandFor, createCommand, type DefineCommand } from './command'
import { type CommandFailure, type Ending, EXIT_BROKEN_PIPE, EXIT_USAGE, failed, printed, type Printing, usageHelp } from './ending'
import { firstOf, type Found } from './found'
import { type ConfigOf, type GlobalInputs, isGlobalFlag, readGlobals } from './globals'
import { helpText } from './help'
import type { Env } from './input-source'
import { type JsonSwitch, readJsonSwitch } from './json-switch'
import { type OpenCliTemplate, openCliText } from './opencli'
import { createOwnVersionReader, type OwnVersion, type OwnVersionRequest } from './own-version'
import type { GivenOrAbsent } from './presence'
import { createProgress, type Report } from './progress'
import { readArgv } from './read-argv'
import { isOfRootCommand } from './root-command'
import { createStreamCommand, type DefineStreamCommand } from './stream-command'
import { type CommandUsageError, type UsageError, usageMessage } from './usage'

export interface ClibindRuntimePorts {
  readonly terminal: Terminal
  readonly process: OwnProcess
  readonly files: Files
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

export type CreateSdk<G extends GlobalInputs, Sdk, F extends CommandFailure> = (config: ConfigOf<G>, report: Report) => Result<Sdk, F>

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
  return misplaced.kind === 'found' ? { kind: 'misplaced-global-option', word: misplaced.value } : { kind: 'unknown-command', words }
}

const refused = (printing: Printing, exitCode: ExitCode, error: UsageError): Ending =>
  failed(printing, exitCode, { kind: error.kind, message: usageMessage(error) })

const unmatchedEnding = ({ opencli, globals }: MainInput<GlobalInputs>, { printing, words }: Omit<PrintingRead, 'hasValue'>): Ending => {
  if (!isComplete(opencli, words)) return refused(printing, EXIT_USAGE, unmatchedError(opencli, globals, words))
  return printing === 'json' ? refused(printing, EXIT_USAGE, { kind: 'missing-command', words }) : usageHelp(helpText(opencli, words))
}

const isMistyped = (command: readonly string[], words: readonly string[]): boolean =>
  command.length === 0 && words.slice(0, 1).some(word => !word.startsWith('-'))

const hasStrayWord = (opencli: OpenCliTemplate, words: readonly string[], error: CommandUsageError): boolean => {
  const { others } = readArgv({ ...opencli.command, options: opencli.command.options.filter(isOfRootCommand) }, words)
  const read = error.kind === 'unknown-option' ? others.slice(0, others.indexOf(error.flag)) : others
  return error.kind === 'unexpected-arguments' || read.some(word => !word.startsWith('-'))
}

const placed =
  ({ globals, opencli }: MainInput<GlobalInputs>, command: readonly string[], words: readonly string[]) =>
  (error: CommandUsageError): UsageError => {
    if (command.length === 0 && hasStrayWord(opencli, words, error)) return { kind: 'unknown-command', words }
    return error.kind === 'unknown-option' && isGlobalFlag(globals, error.flag)
      ? { kind: 'misplaced-global-option', word: error.flag }
      : error
  }

const readPrinting = ({ argv, opencli, jsonSwitch }: MainInput<GlobalInputs>): PrintingRead =>
  jsonSwitch.kind === 'absent'
    ? { printing: 'declared', hasValue: false, words: argv }
    : readJsonSwitch(opencli.command, jsonSwitch.value.flag, argv)

const run = async <G extends GlobalInputs, Sdk, F extends CommandFailure>(
  { files, terminal }: ClibindRuntimePorts,
  input: MainInput<G>,
  { printing, hasValue, words }: PrintingRead,
  createSdk: CreateSdk<G, Sdk, F>,
  commands: readonly CommandArgument<Sdk>[],
  report: Report,
): Promise<Ending> => {
  const answered = await runtimeEnding(files, words, input.versionFrom, input.opencli)
  if (answered.kind === 'found') return answered.value
  const { config, rest } = readGlobals(input.globals, words, input.env)
  const stream = createStreamCommand<Sdk>(terminal)
  const matched = commandFor(
    commands.map(define => define(createCommand, stream)),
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
    if (!call.ok) return refused(printing, call.error.kind === 'unknown-command' ? EXIT_USAGE : command.usageExit, call.error)
    if (!config.ok) return refused(printing, command.usageExit, config.error)
    const sdk = createSdk(config.value, report)
    return sdk.ok ? call.value(sdk.value, printing) : failed(printing, command.usageExit, sdk.error)
  }
  const ended = await fromPromise(called(), (): Defect => DEFECT)
  return ended.ok ? ended.value : failed(printing, command.defectExit, ended.error)
}

const streamOf = (ending: Ending): TerminalStream => (ending.kind === 'result' ? 'stdout' : 'stderr')

const written = async (terminal: Terminal, ending: Ending): Promise<ExitCode> => {
  if (ending.text === '') return ending.exitCode
  const outcome = await terminal.write(streamOf(ending), ending.text)
  switch (outcome.kind) {
    case 'written':
      return ending.exitCode
    case 'closed':
      return ending.kind === 'result' ? EXIT_BROKEN_PIPE : ending.exitCode
    case 'failed':
      return EXIT_FAILURE
  }
}

export const createClibindRuntime = ({ ports }: ClibindRuntimeOptions): ClibindRuntime => ({
  main: async (input, createSdk, ...commands) => {
    const progress = createProgress(ports.terminal)
    const read = readPrinting(input)
    const ended = await fromPromise(run(ports, input, read, createSdk, commands, progress.report), (): Defect => DEFECT)
    const ending = ended.ok ? ended.value : failed(read.printing, EXIT_FAILURE, ended.error)
    await progress.settled()
    ports.process.setExitCode(await written(ports.terminal, ending))
  },
})
