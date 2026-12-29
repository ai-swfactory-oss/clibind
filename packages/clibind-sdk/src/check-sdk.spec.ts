import type { Tree } from '@ai-swfactory-oss/files'
import { beforeAll, describe, expect, it } from 'vitest'

import { CALLS_MAPPING, CALLS_SDK, LIST } from '../tests/calls'
import { checkSdk } from './check-sdk'
import type { CliMapping } from './mapping'

const DIRECTORY = 'packages/calls-cli'

const DISAGREEMENTS: readonly { readonly title: string; readonly mapping: CliMapping; readonly message: string }[] = [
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
            { kind: 'option', flag: '--since', field: ['filter', 'since'], type: 'string', description: 'First day.' },
            { kind: 'option', flag: '--until', field: ['filter', 'until'], type: 'string', description: 'Last day.' },
          ],
        },
      ],
    },
    message: "the command 'calls list' fills the field filter.until, which the operation calls.list does not take",
  },
  {
    title: 'an input whose type the field does not hold is refused naming the command and the field',
    mapping: {
      ...CALLS_MAPPING,
      commands: [
        { ...LIST, input: [{ kind: 'option', flag: '--since', field: ['filter', 'since'], type: 'number', description: 'First day.' }] },
      ],
    },
    message: "the command 'calls list' cannot fill the field filter.since: Type 'number' does not satisfy the constraint 'string'.",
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
      globals: [{ flag: '--region', env: 'CALLS_REGION', field: ['region'], type: 'string', description: 'The region.' }],
    },
    message: "the global option --region fills the field region, which the sdk's config does not have",
  },
]

describe('a mapping and the sdk it names', () => {
  let tree: Tree
  let withoutResult: Tree
  let withClock: Tree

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
