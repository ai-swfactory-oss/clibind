import type { Tree } from '@ai-swfactory-oss/files'
import { compileProject } from '@ai-swfactory-oss/typescript'
import { describe, expect, it } from 'vitest'

import { callOf, CALLS_MAPPING, CALLS_SDK, CALLS_SDK_MANIFEST, callsTree, CLI_DIRECTORY, listWith, textFile, textsOf } from '../tests/calls'
import runtime from '../tests/generated/runtime-types.json'
import { compile } from './compile'
import { STANDARD_TYPES } from './standard-types'

const CLI_SOURCE = `#!/usr/bin/env node
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import { createClibindRuntime, failureCodeOf } from '@ai-swfactory-oss/clibind-runtime'
import { createOwnVersionReader } from '@ai-swfactory-oss/clibind-runtime/own-version'
import { createNodeFiles } from '@ai-swfactory-oss/files/node'
import { createNodeOwnProcess } from '@ai-swfactory-oss/process/node'
import { createNodeTerminal } from '@ai-swfactory-oss/terminal/node'
import { createCalls } from '@example/calls-sdk'

import opencli from './cli.opencli.json' with { type: 'json' }

await createClibindRuntime({ ports: { terminal: createNodeTerminal(), process: createNodeOwnProcess() } }).main({
  argv: process.argv.slice(2),
  env: process.env,
  version: await createOwnVersionReader({ ports: { files: createNodeFiles({ root: '/' }) } }).read({
    packageName: '@example/calls-cli',
    fromPath: fileURLToPath(import.meta.url).slice(1),
  }),
  opencli: opencli,
  globals: {
    account: { flag: '--account', env: 'CALLS_ACCOUNT', type: 'string' },
  },
  createSdk: (config) => createCalls({ account: config.account }),
  commands: (command) => [
    command({
      words: ['calls', 'list'],
      input: {
        since: { kind: 'option', flag: '--since', type: 'string' },
      },
      run: (sdk, input) => sdk.calls.list({ filter: { since: input.since }, options: { details: false } }),
      output: 'json',
      exits: { 'not-found': failureCodeOf(3) },
    }),
    command({
      words: ['calls', 'get'],
      input: {
        id: { kind: 'positional', type: 'string' },
      },
      run: (sdk, input) => sdk.calls.get(input.id, { details: true }),
      output: 'json',
      exits: {},
    }),
  ],
})
`

const OPENCLI = {
  opencli: '0.1',
  info: { title: 'calls' },
  command: {
    name: 'calls',
    description: 'Reads phone calls.',
    options: [
      {
        name: '--account',
        description: 'The account to read. Read from CALLS_ACCOUNT when absent.',
        required: false,
        arguments: [{ name: 'account', required: true }],
      },
    ],
    arguments: [],
    commands: [
      {
        name: 'calls',
        description: 'Reads calls.',
        options: [],
        arguments: [],
        commands: [
          {
            name: 'list',
            description: 'Lists calls.',
            options: [{ name: '--since', description: 'First day.', required: true, arguments: [{ name: 'since', required: true }] }],
            arguments: [],
            commands: [],
          },
          {
            name: 'get',
            description: 'Prints one call.',
            options: [],
            arguments: [{ name: 'id', description: 'The call.', required: true }],
            commands: [],
          },
        ],
      },
    ],
    exitCodes: [
      { code: 0, description: 'success' },
      { code: 1, description: 'failed' },
      { code: 3, description: 'not-found' },
      { code: 64, description: 'usage' },
      { code: 141, description: 'broken-pipe' },
    ],
  },
}

const CLI_PATH = `${CLI_DIRECTORY}/src/cli.ts`

const OPENCLI_PATH = `${CLI_DIRECTORY}/src/cli.opencli.json`

const cliOf = (tree: Tree, call: ReturnType<typeof callOf>): string => textsOf(compile(tree, call))[CLI_PATH] ?? ''

describe('compiling a mapping', () => {
  it('compiling the calls mapping returns the cli.ts and opencli document written out in the spec', () => {
    expect(textsOf(compile(callsTree(CALLS_SDK), callOf(CALLS_MAPPING)))).toStrictEqual({
      [OPENCLI_PATH]: `${JSON.stringify(OPENCLI, null, 2)}\n`,
      [CLI_PATH]: CLI_SOURCE,
    })
  })

  it('compiling the same mapping twice returns byte-identical outputs', () => {
    const first = compile(callsTree(CALLS_SDK), callOf(CALLS_MAPPING))

    expect(compile(callsTree(CALLS_SDK), callOf(CALLS_MAPPING))).toStrictEqual(first)
  })

  it('an option whose field is filter.since compiles to a call passing it inside filter', () => {
    expect(cliOf(callsTree(CALLS_SDK), listWith({}))).toContain('sdk.calls.list({ filter: { since: input.since }')
  })

  it('a constant options.details false compiles to a call passing it inside options', () => {
    expect(cliOf(callsTree(CALLS_SDK), listWith({}))).toContain('options: { details: false } })')
  })

  it('an sdk that takes a clock port is created with the standard clock', () => {
    const sdk = CALLS_SDK.replace(
      '(config: { readonly account: string })',
      '(config: { readonly account: string }, options: { readonly ports: { readonly clock: { readonly now: () => number } } })',
    )

    expect(cliOf(callsTree(sdk), callOf(CALLS_MAPPING))).toContain(
      'createSdk: (config) => createCalls({ account: config.account }, { ports: { clock: createStandardClock() } })',
    )
  })
})

const RUNTIME_DIRECTORY = 'packages/clibind-runtime'

const CHECKED_DIRECTORY = `${RUNTIME_DIRECTORY}/calls-cli`

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: 'es2022',
    module: 'esnext',
    moduleResolution: 'bundler',
    customConditions: ['source'],
    types: [],
    strict: true,
    noEmit: true,
    skipLibCheck: true,
  },
})

const NODE_TYPES = `interface Array<T> { slice(start?: number): T[] }
interface String { slice(start?: number): string }
interface ImportMeta { readonly url: string }
declare module 'node:process' {
  const process: { readonly argv: string[]; readonly env: Record<string, string | undefined> }
  export default process
}
declare module 'node:url' {
  export const fileURLToPath: (url: string) => string
}
`

const errorCodes = (cli: string, sdk: string): readonly number[] => {
  const path = `${CHECKED_DIRECTORY}/cli.ts`
  const node = `${CHECKED_DIRECTORY}/node.d.ts`
  const { diagnostics } = compileProject(
    {
      entries: [
        ...Object.entries(runtime.files).map(([file, text]) => textFile(`${RUNTIME_DIRECTORY}/${file}`, text)),
        textFile('lib/lib.es2022.full.d.ts', STANDARD_TYPES),
        textFile(node, NODE_TYPES),
        textFile(path, cli),
        textFile(`${CHECKED_DIRECTORY}/cli.opencli.json`, JSON.stringify(OPENCLI)),
        textFile(`${CHECKED_DIRECTORY}/tsconfig.json`, TSCONFIG),
        textFile(`${CHECKED_DIRECTORY}/node_modules/@example/calls-sdk/package.json`, CALLS_SDK_MANIFEST),
        textFile(`${CHECKED_DIRECTORY}/node_modules/@example/calls-sdk/src/index.ts`, sdk),
      ],
    },
    { tsconfig: `${CHECKED_DIRECTORY}/tsconfig.json`, libDirectory: 'lib', outDir: null, rootNames: [node, path] },
  )
  return diagnostics.filter(diagnostic => diagnostic.file === path).map(diagnostic => diagnostic.code)
}

describe('the type safety of a generated cli', () => {
  it('the generated cli.ts type-checks against the fixture sdk with no cast and no any', () => {
    const cli = cliOf(callsTree(CALLS_SDK), callOf(CALLS_MAPPING))

    expect({
      casts: cli.match(/\bas\b|\bany\b/g) ?? [],
      errors: errorCodes(cli, CALLS_SDK),
      errorsOnceTheSdkRenamesList: errorCodes(cli, CALLS_SDK.replace('readonly list:', 'readonly search:')),
    }).toStrictEqual({ casts: [], errors: [], errorsOnceTheSdkRenamesList: [2339] })
  })
})
