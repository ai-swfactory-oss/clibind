import type { CliMapping, CommandMapping } from '../src/mapping'

export const CALLS_SDK = `export type Result<T, F> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: F }
export interface NotFound { readonly kind: 'not-found'; readonly message: string }
export interface BadAccount { readonly kind: 'bad-account'; readonly message: string }
export interface ListRequest {
  readonly filter: { readonly since: string; readonly limit?: number }
  readonly options: { readonly details: boolean }
}
export interface RecentRequest {
  readonly account: string
  readonly limit: number
  readonly since: { readonly kind: 'given'; readonly value: string } | { readonly kind: 'absent' }
}
export interface StateRequest { readonly state: 'open' | 'closed' }
export interface CallsSdk {
  readonly calls: {
    readonly list: (request: ListRequest) => Promise<Result<{ readonly total: number }, NotFound>>
    readonly get: (id: string, options: { readonly details: boolean }) => Promise<Result<{ readonly id: string }, NotFound>>
    readonly count: () => Promise<number>
    readonly recent: (request: RecentRequest) => Promise<Result<{ readonly total: number }, NotFound>>
    readonly byState: (request: StateRequest) => Promise<Result<{ readonly total: number }, NotFound>>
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
  hidden: false,
  input: [
    {
      kind: 'option',
      flag: '--since',
      field: ['filter', 'since'],
      type: 'string',
      presence: { kind: 'required' },
      description: 'First day.',
      hidden: false,
    },
  ],
  constants: [{ field: ['options', 'details'], value: false }],
  output: 'json',
  exits: { 'not-found': 3 },
}

export const RECENT: CommandMapping = {
  words: ['calls', 'recent'],
  operation: ['calls', 'recent'],
  arguments: [],
  description: 'Lists recent calls.',
  hidden: false,
  input: [
    { kind: 'positional', field: ['account'], type: 'string', presence: { kind: 'required' }, description: 'Whose calls.', hidden: false },
    {
      kind: 'option',
      flag: '--limit',
      field: ['limit'],
      type: 'number',
      presence: { kind: 'defaulted', value: 20 },
      description: 'How many calls.',
      hidden: false,
    },
    {
      kind: 'option',
      flag: '--since',
      field: ['since'],
      type: 'string',
      presence: { kind: 'optional' },
      description: 'First day.',
      hidden: false,
    },
  ],
  constants: [],
  output: 'json',
  exits: {},
}

export const BY_STATE: CommandMapping = {
  words: ['calls', 'by-state'],
  operation: ['calls', 'byState'],
  arguments: [],
  description: 'Lists the calls in one state.',
  hidden: false,
  input: [
    {
      kind: 'option',
      flag: '--state',
      field: ['state'],
      type: { kind: 'choice', values: ['open', 'closed'] },
      presence: { kind: 'defaulted', value: 'open' },
      description: 'Which calls.',
      hidden: false,
    },
  ],
  constants: [],
  output: 'json',
  exits: {},
}

export const CALLS_MAPPING: CliMapping = {
  name: 'calls',
  description: 'Reads phone calls.',
  sdk: { package: '@example/calls-sdk', create: 'createCalls', report: { kind: 'none' } },
  globals: [
    {
      kind: 'option',
      flag: '--account',
      env: 'CALLS_ACCOUNT',
      field: ['account'],
      type: 'string',
      presence: { kind: 'required' },
      description: 'The account to read.',
    },
  ],
  groups: { calls: 'Reads calls.' },
  commands: [
    {
      words: ['calls', 'list'],
      operation: ['calls', 'list'],
      arguments: [],
      description: 'Lists calls.',
      hidden: false,
      input: [
        {
          kind: 'option',
          flag: '--since',
          field: ['filter', 'since'],
          type: 'string',
          presence: { kind: 'required' },
          description: 'First day.',
          hidden: false,
        },
      ],
      constants: [{ field: ['options', 'details'], value: false }],
      output: 'json',
      exits: { 'not-found': 3 },
    },
    {
      words: ['calls', 'get'],
      operation: ['calls', 'get'],
      arguments: ['id', 'options'],
      description: 'Prints one call.',
      hidden: false,
      input: [
        { kind: 'positional', field: ['id'], type: 'string', presence: { kind: 'required' }, description: 'The call.', hidden: false },
      ],
      constants: [{ field: ['options', 'details'], value: true }],
      output: 'json',
      exits: {},
    },
  ],
}

export const CLOCK_MAPPING: CliMapping = {
  name: 'clock',
  description: 'Tells the time.',
  sdk: { package: '@example/clock-sdk', create: 'createClock', report: { kind: 'none' } },
  globals: [],
  groups: {},
  commands: [
    {
      words: ['now'],
      operation: ['now'],
      arguments: [],
      description: 'Prints the time.',
      hidden: false,
      input: [],
      constants: [],
      output: 'lines',
      exits: {},
    },
  ],
}
