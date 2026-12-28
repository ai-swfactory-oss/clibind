import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import { createMemoryOwnProcess } from '@ai-swfactory-oss/process/memory'
import type { TerminalStream, TerminalWrite } from '@ai-swfactory-oss/terminal'
import { createMemoryTerminal } from '@ai-swfactory-oss/terminal/memory'

import { failureCodeOf } from '../src/failure-code'
import type { Env } from '../src/globals'
import { createClibindRuntime } from '../src/main'
import type { OpenCliTemplate } from '../src/opencli'
import type { OwnVersion } from '../src/own-version'

interface CallsConfig {
  readonly account: string
  readonly timeout: number
}

type CallsFailure =
  | { readonly kind: 'not-found'; readonly message: string; readonly id: string }
  | { readonly kind: 'offline'; readonly message: string }

interface CallsFilter {
  readonly account: string
  readonly limit: number
  readonly missed: boolean
}

interface CallsSdk {
  readonly calls: {
    readonly count: () => Promise<Result<number, CallsFailure>>
    readonly list: (request: { readonly filter: CallsFilter }) => Promise<Result<CallsFilter, CallsFailure>>
    readonly get: (id: string) => Promise<Result<{ readonly id: string }, CallsFailure>>
    readonly crash: () => Promise<Result<number, CallsFailure>>
  }
  readonly numbers: {
    readonly list: () => Promise<Result<readonly string[], CallsFailure>>
    readonly release: (number: string) => Promise<Result<undefined, CallsFailure>>
  }
}

const createCalls = (config: CallsConfig): Result<CallsSdk, { readonly kind: 'bad-account'; readonly message: string }> => {
  if (config.account === 'closed') return err({ kind: 'bad-account', message: 'the account closed cannot be used' })
  return ok({
    calls: {
      count: () => Promise.resolve(ok(2)),
      list: request => Promise.resolve(ok(request.filter)),
      get: id => Promise.resolve(id.includes('call-1') ? ok({ id }) : err({ kind: 'not-found', message: `there is no call ${id}`, id })),
      crash: () => Promise.reject(new Error('a secret detail')),
    },
    numbers: {
      list: () => Promise.resolve(ok(['+15550100', '+15550101'])),
      release: number => {
        if (number === '+15550100') return Promise.resolve(ok(undefined))
        return Promise.resolve(
          number === '+15550199'
            ? err({ kind: 'offline', message: 'the exchange is offline' })
            : err({ kind: 'not-found', message: `there is no number ${number}`, id: number }),
        )
      },
    },
  })
}

const CALLS_OPENCLI: OpenCliTemplate = {
  opencli: '0.1',
  info: { title: 'calls' },
  command: {
    name: 'calls',
    description: 'Reads phone calls.',
    options: [
      { name: '--account', description: 'The account to read.', required: false, arguments: [{ name: 'account', required: true }] },
      { name: '--timeout', description: 'Seconds to wait.', required: false, arguments: [{ name: 'timeout', required: true }] },
    ],
    arguments: [],
    commands: [
      {
        name: 'calls',
        description: 'Counts calls.',
        options: [],
        arguments: [],
        commands: [
          {
            name: 'list',
            description: 'Lists calls.',
            options: [
              { name: '--limit', description: 'How many calls.', required: true, arguments: [{ name: 'limit', required: true }] },
              { name: '--missed', description: 'Only missed calls.', required: false, arguments: [] },
            ],
            arguments: [{ name: 'account', description: 'Whose calls.', required: true }],
            commands: [],
          },
        ],
      },
    ],
    exitCodes: [{ code: 0, description: 'success' }],
  },
}

export interface CallsRun {
  readonly exitCodes: readonly number[]
  readonly output: readonly TerminalWrite[]
  readonly configs: readonly CallsConfig[]
}

const ENV: Env = { CALLS_ACCOUNT: 'acme', CALLS_TIMEOUT: '30' }

export const runCallsWith = async (
  argv: readonly string[],
  given: { readonly env: Env; readonly closed: readonly TerminalStream[]; readonly version: OwnVersion },
): Promise<CallsRun> => {
  const terminal = createMemoryTerminal({ input: '', output: [], closed: given.closed })
  const process = createMemoryOwnProcess({ exitCodes: [] })
  const configs: CallsConfig[] = []
  await createClibindRuntime({ ports: { terminal, process } }).main({
    argv,
    env: given.env,
    version: given.version,
    opencli: CALLS_OPENCLI,
    globals: {
      account: { flag: '--account', env: 'CALLS_ACCOUNT', type: 'string' },
      timeout: { flag: '--timeout', env: 'CALLS_TIMEOUT', type: 'number' },
    },
    createSdk: config => {
      configs.push(config)
      return createCalls(config)
    },
    commands: command => [
      command({ words: ['calls'], input: {}, run: sdk => sdk.calls.count(), output: 'json', exits: {} }),
      command({
        words: ['calls', 'list'],
        input: {
          account: { kind: 'positional', type: 'string' },
          limit: { kind: 'option', flag: '--limit', type: 'number' },
          missed: { kind: 'switch', flag: '--missed' },
        },
        run: (sdk, input) => sdk.calls.list({ filter: { account: input.account, limit: input.limit, missed: input.missed } }),
        output: 'json',
        exits: {},
      }),
      command({
        words: ['calls', 'get'],
        input: { id: { kind: 'positional', type: 'string' } },
        run: (sdk, input) => sdk.calls.get(input.id),
        output: 'json',
        exits: { 'not-found': failureCodeOf(3) },
      }),
      command({ words: ['calls', 'crash'], input: {}, run: sdk => sdk.calls.crash(), output: 'json', exits: {} }),
      command({ words: ['numbers', 'list'], input: {}, run: sdk => sdk.numbers.list(), output: 'lines', exits: {} }),
      command({
        words: ['numbers', 'release'],
        input: { number: { kind: 'positional', type: 'string' } },
        run: (sdk, input) => sdk.numbers.release(input.number),
        output: 'exit-code',
        exits: { 'not-found': failureCodeOf(3) },
      }),
    ],
  })
  return { exitCodes: process.state().exitCodes, output: terminal.state().output, configs }
}

export const runCalls = (argv: readonly string[]): Promise<CallsRun> =>
  runCallsWith(argv, { env: ENV, closed: [], version: { kind: 'found', version: '1.2.3' } })
