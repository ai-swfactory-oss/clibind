import type { FileEntry, Tree } from '@ai-swfactory-oss/files'

import type { CompileCall } from '../src/compile'
import type { CompileResult } from '../src/diagnostic'
import type { CliMapping, CommandMapping } from '../src/mapping'

export const CLI_DIRECTORY = 'packages/calls-cli'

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

export const CALLS_SDK_MANIFEST = JSON.stringify({
  name: '@example/calls-sdk',
  type: 'module',
  exports: { '.': { source: './src/index.ts', types: './dist/index.d.ts', import: './dist/index.js' } },
})

const encoder = new TextEncoder()

const decoder = new TextDecoder()

export const textFile = (path: string, text: string): FileEntry => ({
  path,
  kind: 'file',
  content: encoder.encode(text),
  executable: false,
})

export const callsTree = (sdk: string): Tree => ({
  entries: [
    textFile(`${CLI_DIRECTORY}/package.json`, JSON.stringify({ name: '@example/calls-cli', version: '1.0.0' })),
    { path: `${CLI_DIRECTORY}/node_modules/@example/calls-sdk`, kind: 'symlink', target: '../../../calls-sdk' },
    textFile('packages/calls-sdk/package.json', CALLS_SDK_MANIFEST),
    textFile('packages/calls-sdk/src/index.ts', sdk),
  ],
})

export const LIST: CommandMapping = {
  words: ['calls', 'list'],
  operation: ['calls', 'list'],
  description: 'Lists calls.',
  input: [{ kind: 'option', flag: '--since', field: ['filter', 'since'], type: 'string', description: 'First day.' }],
  constants: [{ field: ['options', 'details'], value: false }],
  output: 'json',
  exits: { 'not-found': 3 },
}

const GET: CommandMapping = {
  words: ['calls', 'get'],
  operation: ['calls', 'get'],
  arguments: ['id', 'options'],
  description: 'Prints one call.',
  input: [{ kind: 'positional', field: ['id'], type: 'string', description: 'The call.' }],
  constants: [{ field: ['options', 'details'], value: true }],
  output: 'json',
  exits: {},
}

export const CALLS_MAPPING: CliMapping = {
  name: 'calls',
  description: 'Reads phone calls.',
  sdk: { package: '@example/calls-sdk', create: 'createCalls' },
  globals: [{ flag: '--account', env: 'CALLS_ACCOUNT', field: ['account'], type: 'string', description: 'The account to read.' }],
  groups: { calls: 'Reads calls.' },
  commands: [LIST, GET],
}

export const callOf = (mapping: CliMapping): CompileCall => ({ directory: CLI_DIRECTORY, output: `${CLI_DIRECTORY}/src`, mapping })

export const listWith = (change: Partial<CommandMapping>): CompileCall => callOf({ ...CALLS_MAPPING, commands: [{ ...LIST, ...change }] })

export const textsOf = (result: CompileResult): Readonly<Record<string, string>> =>
  result.kind === 'compiled'
    ? Object.fromEntries(result.outputs.map(output => [output.path, decoder.decode(output.bytes)]))
    : Object.fromEntries(result.diagnostics.map(diagnostic => [diagnostic.path, diagnostic.message]))

export const refusalOf = (messages: readonly string[]): CompileResult => ({
  kind: 'refused',
  diagnostics: messages.map(message => ({ path: CLI_DIRECTORY, message })),
})
