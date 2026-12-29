import type { Files } from '@ai-swfactory-oss/files'
import { fromPromise, type Result } from '@ai-swfactory-oss/fp'
import { EXIT_FAILURE, type ExitCode, type OwnProcess } from '@ai-swfactory-oss/process'
import type { Terminal, TerminalStream } from '@ai-swfactory-oss/terminal'

import { type Command, command, commandFor, type DefineCommand } from './command'
import { type CommandFailure, type Ending, exitCodeOr, failed, printed, usageEnding } from './ending'
import type { Found } from './found'
import { type ConfigOf, type Env, type GlobalInputs, readGlobals } from './globals'
import { helpText } from './help'
import { type OpenCliTemplate, openCliText } from './opencli'
import { createOwnVersionReader, type OwnVersion, type OwnVersionRequest } from './own-version'
import { END_OF_OPTIONS } from './scalar'
import { usageMessage } from './usage'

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
}

export type CreateSdk<G extends GlobalInputs, Sdk, F extends CommandFailure> = (config: ConfigOf<G>) => Result<Sdk, F>

export type CommandArgument<Sdk> = (command: DefineCommand<Sdk>) => Command<Sdk>

export interface ClibindRuntime {
  readonly main: <const G extends GlobalInputs, Sdk, F extends CommandFailure>(
    input: MainInput<G>,
    createSdk: CreateSdk<G, Sdk, F>,
    ...commands: readonly CommandArgument<Sdk>[]
  ) => Promise<void>
}

interface Defect {
  readonly kind: 'defect'
}

const EXIT_BROKEN_PIPE = exitCodeOr(141, EXIT_FAILURE)

const beforeEndOfOptions = (argv: readonly string[]): readonly string[] => {
  const end = argv.indexOf(END_OF_OPTIONS)
  return end === -1 ? argv : argv.slice(0, end)
}

const openCliEnding = (opencli: OpenCliTemplate, version: string): Ending => {
  const text = openCliText(opencli, version)
  return text.ok ? printed(text.value) : failed('the OpenCLI document cannot be written as JSON')
}

const versioned = (version: OwnVersion, endingOf: (version: string) => Ending): Ending =>
  version.kind === 'found' ? endingOf(version.version) : failed("the cli's own package.json has no version")

const runtimeEnding = async (
  files: Files,
  argv: readonly string[],
  versionFrom: OwnVersionRequest,
  opencli: OpenCliTemplate,
): Promise<Found<Ending>> => {
  const words = beforeEndOfOptions(argv)
  if (words.includes('--help') || words.includes('-h')) return { kind: 'found', value: printed(helpText(opencli, words)) }
  const wantsVersion = words.includes('--version')
  if (!wantsVersion && !words.includes('--opencli')) return { kind: 'not-found' }
  const version = await createOwnVersionReader({ ports: { files } }).read(versionFrom)
  return { kind: 'found', value: versioned(version, text => (wantsVersion ? printed(`${text}\n`) : openCliEnding(opencli, text))) }
}

const run = async <G extends GlobalInputs, Sdk, F extends CommandFailure>(
  files: Files,
  input: MainInput<G>,
  createSdk: CreateSdk<G, Sdk, F>,
  commands: readonly CommandArgument<Sdk>[],
): Promise<Ending> => {
  const answered = await runtimeEnding(files, input.argv, input.versionFrom, input.opencli)
  if (answered.kind === 'found') return answered.value
  const globals = readGlobals(input.globals, input.argv, input.env)
  if (!globals.ok) return usageEnding(usageMessage(globals.error))
  const { config, rest } = globals.value
  const matched = commandFor(
    commands.map(define => define(command)),
    rest,
  )
  if (matched.kind === 'not-found') return usageEnding(usageMessage({ kind: 'unknown-command', words: rest }))
  const call = matched.value.prepare(rest.slice(matched.value.words.length))
  if (!call.ok) return usageEnding(usageMessage(call.error))
  const sdk = createSdk(config)
  return sdk.ok ? call.value(sdk.value) : usageEnding(sdk.error.message)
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
    const ended = await fromPromise(run(ports.files, input, createSdk, commands), (): Defect => ({ kind: 'defect' }))
    const ending = ended.ok ? ended.value : failed('the command stopped on an unexpected error')
    ports.process.setExitCode(await written(ports.terminal, ending))
  },
})
