import type { Tree } from '@ai-swfactory-oss/files'
import { beforeAll, describe, expect, it } from 'vitest'

import { BY_STATE, CALLS_MAPPING, CALLS_SDK, LIST, RECENT } from '../tests/calls'
import { checkSdk } from './check-sdk'
import type { CliMapping } from './mapping'

const DIRECTORY = 'packages/calls-cli'

const DISAGREEMENTS: readonly { readonly title: string; readonly mapping: CliMapping; readonly message: string }[] = [
  {
    title: 'a report naming an option that create does not take is refused naming the option',
    mapping: {
      ...CALLS_MAPPING,
      sdk: { package: '@example/calls-sdk', create: 'createCalls', report: { kind: 'option', name: 'onProgress' } },
    },
    message: "the mapping reports to the option onProgress, which the sdk's createCalls does not take",
  },
  {
    title: 'a stream form over an operation that returns one result is refused naming the command',
    mapping: { ...CALLS_MAPPING, commands: [{ ...LIST, operation: ['calls', 'count'], input: [], output: 'json-stream' }] },
    message:
      "the command 'calls list' names the operation calls.count, which must return AsyncIterable<Result<T, F>> for a stream, with kind and message in F: Type 'Promise<number>' does not satisfy the constraint 'AsyncIterable<Ok<unknown> | Err<Failure>>'.",
  },
  {
    title: 'a command naming an operation the sdk does not have is refused naming the command and the operation',
    mapping: { ...CALLS_MAPPING, commands: [{ ...LIST, operation: ['calls', 'search'] }] },
    message: "the command 'calls list' names the operation calls.search, which the sdk does not have",
  },
  {
    title: 'an input naming a field the operation does not take is refused naming the command and the field',
    mapping: {
      ...CALLS_MAPPING,
      commands: [
        {
          ...LIST,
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
            {
              kind: 'option',
              flag: '--until',
              field: ['filter', 'until'],
              type: 'string',
              presence: { kind: 'required' },
              description: 'Last day.',
              hidden: false,
            },
          ],
        },
      ],
    },
    message: "the command 'calls list' fills the field filter.until, which the operation calls.list does not take",
  },
  {
    title: 'an input whose type the field does not hold is refused naming the input, the command and the field',
    mapping: {
      ...CALLS_MAPPING,
      commands: [
        {
          ...LIST,
          input: [
            {
              kind: 'option',
              flag: '--since',
              field: ['filter', 'since'],
              type: 'number',
              presence: { kind: 'required' },
              description: 'First day.',
              hidden: false,
            },
          ],
        },
      ],
    },
    message:
      "the option --since of the command 'calls list' cannot fill the field filter.since: Type 'number' does not satisfy the constraint 'string'.",
  },
  {
    title: 'an operation that returns a bare promise is refused naming its declared return type',
    mapping: { ...CALLS_MAPPING, commands: [{ ...LIST, operation: ['calls', 'count'], input: [], constants: [], exits: {} }] },
    message:
      "the command 'calls list' names the operation calls.count, which must return Promise<Result<T, F>> with kind and message in F: Type 'Promise<number>' does not satisfy the constraint 'Promise<Ok<unknown> | Err<Failure>>'.",
  },
  {
    title: 'an exits entry naming a kind the operation cannot fail with is refused naming the command and the kind',
    mapping: { ...CALLS_MAPPING, commands: [{ ...LIST, exits: { offline: 4 } }] },
    message: "the command 'calls list' declares an exit code for the failure offline, which the operation calls.list cannot return",
  },
  {
    title: 'a global option naming a field the config does not have is refused naming the flag and the field',
    mapping: {
      ...CALLS_MAPPING,
      globals: [
        {
          kind: 'option',
          flag: '--region',
          env: 'CALLS_REGION',
          field: ['region'],
          type: 'string',
          presence: { kind: 'required' },
          description: 'The region.',
        },
      ],
    },
    message: "the global option --region fills the field region, which the sdk's config does not have",
  },
  {
    title: 'an environment global whose type the field does not hold is refused naming the variable and the field',
    mapping: {
      ...CALLS_MAPPING,
      globals: [
        {
          kind: 'environment',
          env: 'CALLS_ACCOUNT',
          field: ['account'],
          type: 'number',
          presence: { kind: 'required' },
          description: 'The account to read.',
        },
      ],
    },
    message:
      "the environment variable CALLS_ACCOUNT cannot fill the field account: Type 'number' does not satisfy the constraint 'string'.",
  },
]

describe('a mapping and the sdk it names', () => {
  let tree: Tree
  let withoutResult: Tree
  let withClock: Tree
  let optional: readonly unknown[]
  let choices: readonly unknown[]
  let reported: readonly unknown[]
  let streamed: readonly unknown[]

  beforeAll(() => {
    const encoder = new TextEncoder()
    const installed: Tree['entries'] = [
      { path: 'packages/calls-cli/node_modules/@example/calls-sdk', kind: 'symlink', target: '../../../calls-sdk' },
      {
        path: 'packages/calls-sdk/package.json',
        kind: 'file',
        content: encoder.encode('{"name":"@example/calls-sdk","type":"module","exports":{".":{"source":"./src/index.ts"}}}'),
        executable: false,
        links: 1,
      },
    ]
    tree = {
      entries: [
        ...installed,
        { path: 'packages/calls-sdk/src/index.ts', kind: 'file', content: encoder.encode(CALLS_SDK), executable: false, links: 1 },
      ],
    }
    withoutResult = {
      entries: [
        ...installed,
        {
          path: 'packages/calls-sdk/src/index.ts',
          kind: 'file',
          content: encoder.encode(CALLS_SDK.replace('Result<CallsSdk, BadAccount>', 'CallsSdk')),
          executable: false,
          links: 1,
        },
      ],
    }
    withClock = {
      entries: [
        ...installed,
        {
          path: 'packages/calls-sdk/src/index.ts',
          kind: 'file',
          content: encoder.encode(
            CALLS_SDK.replace(
              '(config: { readonly account: string })',
              '(config: { readonly account: string }, options: { readonly ports: { readonly clock: { readonly now: () => number } } })',
            ),
          ),
          executable: false,
          links: 1,
        },
      ],
    }
    const reporting: CliMapping = {
      ...CALLS_MAPPING,
      sdk: { package: '@example/calls-sdk', create: 'createCalls', report: { kind: 'option', name: 'report' } },
    }
    reported = ['(message: string) => void', '(page: number) => void'].map(type =>
      checkSdk(
        {
          entries: [
            ...installed,
            {
              path: 'packages/calls-sdk/src/index.ts',
              kind: 'file',
              content: encoder.encode(
                CALLS_SDK.replace(
                  '(config: { readonly account: string })',
                  `(config: { readonly account: string }, options: { readonly report: ${type} })`,
                ),
              ),
              executable: false,
              links: 1,
            },
          ],
        },
        DIRECTORY,
        reporting,
        ['clock'],
      ),
    )
    const watching: Tree = {
      entries: [
        ...installed,
        {
          path: 'packages/calls-sdk/src/index.ts',
          kind: 'file',
          content: encoder.encode(
            CALLS_SDK.replace(
              'readonly count: () => Promise<number>',
              'readonly count: () => AsyncIterable<Result<{ readonly total: number }, NotFound>>',
            ),
          ),
          executable: false,
          links: 1,
        },
      ],
    }
    streamed = [
      checkSdk(
        watching,
        DIRECTORY,
        { ...CALLS_MAPPING, commands: [{ ...LIST, operation: ['calls', 'count'], input: [], constants: [], output: 'json-stream' }] },
        ['clock'],
      ),
      checkSdk(
        watching,
        DIRECTORY,
        { ...CALLS_MAPPING, commands: [{ ...LIST, operation: ['calls', 'count'], input: [], constants: [], output: 'line-stream' }] },
        ['clock'],
      ),
    ]
    optional = [
      checkSdk(tree, DIRECTORY, { ...CALLS_MAPPING, commands: [RECENT] }, ['clock']),
      checkSdk(
        tree,
        DIRECTORY,
        {
          ...CALLS_MAPPING,
          commands: [
            {
              ...LIST,
              input: [
                {
                  kind: 'option',
                  flag: '--since',
                  field: ['filter', 'since'],
                  type: 'string',
                  presence: { kind: 'optional' },
                  description: 'First day.',
                  hidden: false,
                },
              ],
            },
          ],
        },
        ['clock'],
      ),
    ]
    choices = [
      checkSdk(tree, DIRECTORY, { ...CALLS_MAPPING, commands: [BY_STATE] }, ['clock']),
      checkSdk(
        tree,
        DIRECTORY,
        {
          ...CALLS_MAPPING,
          commands: [
            {
              ...BY_STATE,
              input: [
                {
                  kind: 'option',
                  flag: '--state',
                  field: ['state'],
                  type: { kind: 'choice', values: ['open', 'held'] },
                  presence: { kind: 'required' },
                  description: 'Which calls.',
                  hidden: false,
                },
              ],
            },
          ],
        },
        ['clock'],
      ),
    ]
  })

  it('a report option fits when it takes a message, and is refused when it takes something else', () => {
    expect(reported).toStrictEqual([
      { kind: 'fits', ports: [] },
      {
        kind: 'differs',
        messages: [
          "the option report of the sdk's createCalls cannot take the reported messages: Type '(message: string) => void' does not satisfy the constraint '(page: number) => void'.",
        ],
      },
    ])
  })

  it('a stream of objects fits a json stream and is refused for a line stream', () => {
    expect(streamed).toStrictEqual([
      { kind: 'fits', ports: [] },
      {
        kind: 'differs',
        messages: [
          "the command 'calls list' prints a stream of lines, but an item of the operation calls.count is not a string: Type '{ readonly total: number; }' does not satisfy the constraint 'string'.",
        ],
      },
    ])
  })

  it('a choice fits a field that takes its words, and is refused when the field does not take one of them', () => {
    expect(choices).toStrictEqual([
      { kind: 'fits', ports: [] },
      {
        kind: 'differs',
        messages: [
          `the option --state of the command 'calls by-state' cannot fill the field state: Type '"open" | "held"' does not satisfy the constraint '"open" | "closed"'.`,
        ],
      },
    ])
  })

  it('an optional option fits a field that takes given or absent, and is refused for a field that takes only the plain value', () => {
    expect(optional).toStrictEqual([
      { kind: 'fits', ports: [] },
      {
        kind: 'differs',
        messages: [
          `the option --since of the command 'calls list' cannot fill the field filter.since: Type '{ readonly kind: "given"; readonly value: string; } | { readonly kind: "absent"; }' does not satisfy the constraint 'string'.`,
        ],
      },
    ])
  })

  it('an environment global that fills a field the config does not have is refused naming the variable and the field', () => {
    expect(
      checkSdk(
        tree,
        DIRECTORY,
        {
          ...CALLS_MAPPING,
          globals: [
            {
              kind: 'environment',
              env: 'CALLS_TOKEN',
              field: ['token'],
              type: 'string',
              presence: { kind: 'required' },
              description: 'The access token.',
            },
          ],
        },
        ['clock'],
      ),
    ).toStrictEqual({
      kind: 'differs',
      messages: ["the environment variable CALLS_TOKEN fills the field token, which the sdk's config does not have"],
    })
  })

  it('a mapping that agrees with its sdk fits', () => {
    expect(checkSdk(tree, DIRECTORY, CALLS_MAPPING, ['clock'])).toStrictEqual({ kind: 'fits', ports: [] })
  })

  it('an sdk that takes a known port fits and needs that port', () => {
    expect(checkSdk(withClock, DIRECTORY, CALLS_MAPPING, ['clock', 'files'])).toStrictEqual({ kind: 'fits', ports: ['clock'] })
  })

  it.each(DISAGREEMENTS)('$title', ({ mapping, message }) => {
    expect(checkSdk(tree, DIRECTORY, mapping, ['clock'])).toStrictEqual({ kind: 'differs', messages: [message] })
  })

  it('a create that returns the sdk itself is refused naming what it returns', () => {
    expect(checkSdk(withoutResult, DIRECTORY, CALLS_MAPPING, ['clock'])).toStrictEqual({
      kind: 'differs',
      messages: [
        "the sdk's createCalls must return Result<Sdk, F> with kind and message in F: Type 'CallsSdk' does not satisfy the constraint 'Ok<unknown> | Err<Failure>'.",
      ],
    })
  })
})
