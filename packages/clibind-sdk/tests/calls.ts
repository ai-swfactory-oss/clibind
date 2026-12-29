import type { CliMapping, CommandMapping } from '../src/mapping'

export const CALLS_SDK = `export type Result<T, F> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: F }
export interface NotFound { readonly kind: 'not-found'; readonly message: string }
export interface BadAccount { readonly kind: 'bad-account'; readonly message: string }
export interface ListRequest {
  readonly filter: { readonly since: string; readonly limit?: number }
  readonly options: { readonly details: boolean }
}
export interface CallsSdk {
  readonly calls: {
    readonly list: (request: ListRequest) => Promise<Result<{ readonly total: number }, NotFound>>
    readonly get: (id: string, options: { readonly details: boolean }) => Promise<Result<{ readonly id: string }, NotFound>>
    readonly count: () => Promise<number>
  }
}
export declare const createCalls: (config: { readonly account: string }) => Result<CallsSdk, BadAccount>
`

export const CLOCK_SDK = `export type Result<T, F> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: F }
export interface Stopped { readonly kind: 'stopped'; readonly message: string }
export interface ClockSdk { readonly now: () => Promise<Result<readonly string[], Stopped>> }
export interface ClockOptions { readonly ports: { readonly clock: { readonly now: () => number } } }
export declare const createClock: (config: {}, options: ClockOptions) => Result<ClockSdk, Stopped>
`

export const LIST: CommandMapping = {
  words: ['calls', 'list'],
  operation: ['calls', 'list'],
  arguments: [],
  description: 'Lists calls.',
  input: [{ kind: 'option', flag: '--since', field: ['filter', 'since'], type: 'string', description: 'First day.' }],
  constants: [{ field: ['options', 'details'], value: false }],
  output: 'json',
  exits: { 'not-found': 3 },
}

export const CALLS_MAPPING: CliMapping = {
  name: 'calls',
  description: 'Reads phone calls.',
  sdk: { package: '@example/calls-sdk', create: 'createCalls' },
  globals: [{ flag: '--account', env: 'CALLS_ACCOUNT', field: ['account'], type: 'string', description: 'The account to read.' }],
  groups: { calls: 'Reads calls.' },
  commands: [
    {
      words: ['calls', 'list'],
      operation: ['calls', 'list'],
      arguments: [],
      description: 'Lists calls.',
      input: [{ kind: 'option', flag: '--since', field: ['filter', 'since'], type: 'string', description: 'First day.' }],
      constants: [{ field: ['options', 'details'], value: false }],
      output: 'json',
      exits: { 'not-found': 3 },
    },
    {
      words: ['calls', 'get'],
      operation: ['calls', 'get'],
      arguments: ['id', 'options'],
      description: 'Prints one call.',
      input: [{ kind: 'positional', field: ['id'], type: 'string', description: 'The call.' }],
      constants: [{ field: ['options', 'details'], value: true }],
      output: 'json',
      exits: {},
    },
  ],
}

export const CLOCK_MAPPING: CliMapping = {
  name: 'clock',
  description: 'Tells the time.',
  sdk: { package: '@example/clock-sdk', create: 'createClock' },
  globals: [],
  groups: {},
  commands: [
    {
      words: ['now'],
      operation: ['now'],
      arguments: [],
      description: 'Prints the time.',
      input: [],
      constants: [],
      output: 'lines',
      exits: {},
    },
  ],
}
