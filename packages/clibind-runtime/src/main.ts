import type { Result } from '@ai-swfactory-oss/fp'
import { EXIT_FAILURE, type OwnProcess } from '@ai-swfactory-oss/process'
import type { Terminal } from '@ai-swfactory-oss/terminal'

import { type Command, command, commandFor, type DefineCommand } from './command'
import { type CommandFailure, DEFECT, type Ending, failed, printed, usageError, written } from './ending'
import { type ConfigOf, type Env, type GlobalInputs, readGlobals } from './globals'
import { helpText } from './help'
import { type OpenCliTemplate, openCliText } from './opencli'
import type { OwnVersion } from './own-version'
import { END_OF_OPTIONS } from './scalar'

export interface ClibindRuntimePorts {
  readonly terminal: Terminal
  readonly process: OwnProcess
}

export interface ClibindRuntimeOptions {
  readonly ports: ClibindRuntimePorts
}

export interface MainInput<G extends GlobalInputs, Sdk> {
  readonly argv: readonly string[]
  readonly env: Env
  readonly version: OwnVersion
  readonly opencli: OpenCliTemplate
  readonly globals: G
  readonly createSdk: (config: ConfigOf<G>) => Result<Sdk, CommandFailure>
  readonly commands: (command: DefineCommand<Sdk>) => readonly Command<Sdk>[]
}

export interface ClibindRuntime {
  readonly main: <const G extends GlobalInputs, Sdk>(input: MainInput<G, Sdk>) => Promise<void>
}

const beforeEndOfOptions = (argv: readonly string[]): readonly string[] => {
  const end = argv.indexOf(END_OF_OPTIONS)
  return end === -1 ? argv : argv.slice(0, end)
}

const versioned = (version: OwnVersion, textOf: (version: string) => string): Ending =>
  version.kind === 'found' ? printed(textOf(version.version)) : failed("the cli's own package.json has no version")

const runtimeEnding = (argv: readonly string[], version: OwnVersion, opencli: OpenCliTemplate): Ending | undefined => {
  const words = beforeEndOfOptions(argv)
  if (words.includes('--help') || words.includes('-h')) return printed(helpText(opencli, words))
  if (words.includes('--version')) return versioned(version, text => `${text}\n`)
  if (words.includes('--opencli')) return versioned(version, text => openCliText(opencli, text))
  return undefined
}

const run = async <G extends GlobalInputs, Sdk>(input: MainInput<G, Sdk>): Promise<Ending> => {
  const answered = runtimeEnding(input.argv, input.version, input.opencli)
  if (answered !== undefined) return answered
  const globals = readGlobals(input.globals, input.argv, input.env)
  if (!globals.ok) return usageError(globals.error)
  const { config, rest } = globals.value
  const matched = commandFor(input.commands(command), rest)
  if (matched === undefined) return usageError(`no command matches '${rest.join(' ')}'`)
  const call = matched.prepare(rest.slice(matched.words.length))
  if (!call.ok) return usageError(call.error)
  const sdk = input.createSdk(config)
  return sdk.ok ? call.value(sdk.value) : usageError(sdk.error.message)
}

export const createClibindRuntime = ({ ports }: ClibindRuntimeOptions): ClibindRuntime => ({
  main: async input => {
    const ending = await run(input).catch(() => DEFECT)
    ports.process.setExitCode(await written(ports.terminal, ending).catch(() => EXIT_FAILURE))
  },
})
