import { err, type Result } from '@ai-swfactory-oss/fp'
import { EXIT_FAILURE } from '@ai-swfactory-oss/process'

import type { Checked, ConfigFrom } from './checked-data'
import type { CliData, CommandData } from './cli-data'
import type { CloseSdk } from './closing'
import type { Command, CommandInputs, InputValues } from './command'
import type { CommandExit, CommandFailure } from './ending'
import { failureCodeOf } from './failure-code'
import { fieldsOf, type Fill } from './filled'
import type { ConfigOf, GlobalInputs } from './globals'
import type { Env } from './input-source'
import type { StopSignal } from './interruption'
import type { FileObject } from './json-tree'
import { type ClibindRuntimeOptions, type ClibindRuntimePorts, type CommandArgument, createClosingMain, endProcess } from './main'
import { nameIn } from './name-in'
import { openCliOf } from './opencli-of'
import { type Fields, type FieldValue, operationAt, type SdkGroup } from './operation-at'
import type { OwnVersionRequest } from './own-version'
import { given } from './presence'
import type { Report } from './progress'
import { readCli } from './read-cli'

export interface CliInput {
  readonly argv: readonly string[]
  readonly env: Env
  readonly stdinIsTerminal: boolean | undefined
  readonly stdoutIsTerminal: boolean | undefined
  readonly versionFrom: OwnVersionRequest
}

export interface CliRunner {
  readonly runCli: <const D extends FileObject, Sdk, F extends CommandFailure>(
    input: CliInput,
    data: D & Checked<D, Sdk>,
    create: (config: ConfigFrom<D>, report: Report, stopSignal: StopSignal) => Result<Sdk, F>,
  ) => Promise<void>
}

interface MissingOperation {
  readonly kind: 'missing-operation'
  readonly message: string
}

interface UnfilledConfig {
  readonly kind: 'unfilled-config'
  readonly message: string
}

interface Named {
  readonly field: readonly string[]
}

const named = <T extends Named>(items: readonly T[]): Readonly<Record<string, T>> =>
  Object.fromEntries(items.map(item => [nameIn(items, item.field), item]))

const fillsOf = (items: readonly Named[], values: InputValues<CommandInputs> | ConfigOf<GlobalInputs>): readonly Fill[] =>
  items.flatMap(({ field }) =>
    Object.entries(values)
      .filter(([name]) => name === nameIn(items, field))
      .map(([, value]): Fill => ({ field, value })),
  )

const argumentsOf = (command: CommandData, values: InputValues<CommandInputs>): readonly FieldValue[] => {
  const fills = [...fillsOf(command.input, values), ...command.constants]
  if (command.arguments.length === 0) return fills.length === 0 ? [] : [fieldsOf(fills)]
  const fields = fieldsOf(fills)
  return command.arguments.flatMap(name => Object.entries(fields).flatMap(([key, value]) => (key === name ? [value] : [])))
}

const exitsOf = ({ exits, resultExits, usageExit, defectExit }: CommandData): readonly CommandExit<string>[] => [
  ...Object.entries(exits).map(([kind, code]): CommandExit<string> => ({ kind, code: failureCodeOf(code) })),
  ...resultExits.map(({ field, value, code }): CommandExit<string> => ({ on: 'result', field, value, code: failureCodeOf(code) })),
  { on: 'usage', code: failureCodeOf(usageExit) },
  { on: 'defect', code: failureCodeOf(defectExit) },
]

const missing = (operation: readonly string[]): Result<never, MissingOperation> =>
  err({ kind: 'missing-operation', message: `the sdk has no operation ${operation.join('.')}` })

const missingStream = async function* (command: CommandData): AsyncIterable<Result<never, MissingOperation>> {
  yield await Promise.resolve(missing(command.operation))
}

const isGroup = <Sdk, R>(sdk: Sdk): sdk is Sdk & SdkGroup<R> => typeof sdk === 'object' && sdk !== null

const NOT_FOUND = { kind: 'not-found' } as const

const commandArgument =
  <Sdk, F extends CommandFailure>(data: CommandData): CommandArgument<Sdk> =>
  (command, stream) => {
    const { words, output } = data
    const input: CommandInputs = named(data.input)
    const exits = exitsOf(data)
    if (output === 'line-stream' || output === 'json-stream')
      return stream<CommandInputs, unknown, CommandFailure>(
        { words, input, output, exits },
        (sdk, values): AsyncIterable<Result<unknown, F | MissingOperation>> => {
          const operation = isGroup<Sdk, AsyncIterable<Result<unknown, F>>>(sdk) ? operationAt(sdk, data.operation) : NOT_FOUND
          return operation.kind === 'found' ? operation.value(...argumentsOf(data, values)) : missingStream(data)
        },
      )
    return command<CommandInputs, unknown, CommandFailure>(
      { words, input, output, exits },
      async (sdk, values): Promise<Result<unknown, F | MissingOperation>> => {
        const operation = isGroup<Sdk, Result<unknown, F> | Promise<Result<unknown, F>>>(sdk) ? operationAt(sdk, data.operation) : NOT_FOUND
        return operation.kind === 'found' ? operation.value(...argumentsOf(data, values)) : missing(data.operation)
      },
    )
  }

const closeOf =
  <Sdk, F extends CommandFailure>({ close }: CliData): CloseSdk<Sdk> =>
  async sdk => {
    if (close.kind === 'absent') return { kind: 'closed' }
    const operation = isGroup<Sdk, Result<unknown, F> | Promise<Result<unknown, F>>>(sdk) ? operationAt(sdk, close.value) : NOT_FOUND
    const closed = operation.kind === 'found' ? await operation.value() : missing(close.value)
    return closed.ok ? { kind: 'closed' } : { kind: 'close-failed', failure: { kind: closed.error.kind, message: closed.error.message } }
  }

const refusedWithoutTerminal = <Sdk>(command: Command<Sdk>): Command<Sdk> => ({
  ...command,
  prepare: (words, env) => {
    const call = command.prepare(words, env)
    return call.ok ? err({ kind: 'missing-terminal', words: command.words }) : call
  },
})

const isConfig = <D extends FileObject>(cli: CliData, config: Fields): config is Fields & ConfigFrom<D> =>
  cli.globals.every(({ field }) => field.slice(0, 1).every(name => Object.hasOwn(config, name)))

const refuse = async ({ terminal, process }: ClibindRuntimePorts, message: string): Promise<void> => {
  await terminal.write('stderr', `${message}\n`)
  await endProcess(process, EXIT_FAILURE)
}

export const createCliRunner = ({ ports }: ClibindRuntimeOptions): CliRunner => ({
  runCli: async <const D extends FileObject, Sdk, F extends CommandFailure>(
    { argv, env, stdinIsTerminal, stdoutIsTerminal, versionFrom }: CliInput,
    data: D & Checked<D, Sdk>,
    create: (config: ConfigFrom<D>, report: Report, stopSignal: StopSignal) => Result<Sdk, F>,
  ): Promise<void> => {
    const read = readCli(data)
    if (!read.ok) return refuse(ports, read.error.message)
    const cli = read.value
    const globals: GlobalInputs = named(cli.globals)
    const hasTerminal = stdinIsTerminal === true && stdoutIsTerminal === true
    await createClosingMain({ ports })(
      { argv, env, versionFrom, opencli: openCliOf(cli), globals, jsonSwitch: cli.jsonSwitch },
      (values, report, stopSignal): Result<Sdk, F | UnfilledConfig> => {
        const config = fieldsOf(fillsOf(cli.globals, values))
        return isConfig<D>(cli, config)
          ? create(config, report, stopSignal)
          : err({ kind: 'unfilled-config', message: 'the globals do not fill the config' })
      },
      cli.close.kind === 'given' ? given(closeOf<Sdk, F>(cli)) : cli.close,
      cli.commands.map((entry): CommandArgument<Sdk> => {
        const argument = commandArgument<Sdk, F>(entry)
        return entry.needsTerminal && !hasTerminal ? (command, stream) => refusedWithoutTerminal(argument(command, stream)) : argument
      }),
    )
  },
})
