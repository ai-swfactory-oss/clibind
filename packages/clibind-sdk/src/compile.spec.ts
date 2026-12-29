import type { Tree } from '@ai-swfactory-oss/files'
import { assert, beforeAll, describe, expect, it } from 'vitest'

import { CALLS_MAPPING, CALLS_SDK, LIST, RECENT } from '../tests/calls'
import { compile, type CompileCall } from './compile'

const CLI_SOURCE = `#!/usr/bin/env node
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import { createClibindRuntime, failureCodeOf } from '@ai-swfactory-oss/clibind-runtime'
import { createNodeFiles } from '@ai-swfactory-oss/files/node'
import { createNodeOwnProcess } from '@ai-swfactory-oss/process/node'
import { createNodeTerminal } from '@ai-swfactory-oss/terminal/node'
import { createCalls } from '@example/calls-sdk'

import opencli from './cli.opencli.json' with { type: 'json' }

void createClibindRuntime({
  ports: {
    terminal: createNodeTerminal(),
    process: createNodeOwnProcess(),
    files: createNodeFiles({ root: '/' }),
  },
}).main(
  {
    argv: process.argv.slice(2),
    env: process.env,
    versionFrom: {
      packageName: '@example/calls-cli',
      fromPath: fileURLToPath(import.meta.url).slice(1),
    },
    opencli: opencli,
    globals: {
      account: {
        flag: '--account',
        env: 'CALLS_ACCOUNT',
        type: 'string',
        presence: { kind: 'required' },
      },
    },
  },
  config =>
    createCalls({
      account: config.account,
    }),
  command =>
    command(
      {
        words: ['calls', 'list'],
        input: {
          since: {
            kind: 'option',
            flag: '--since',
            type: 'string',
            presence: { kind: 'required' },
          },
        },
        output: 'json',
        exits: [{ kind: 'not-found', code: failureCodeOf(3) }],
      },
      (sdk, input) =>
        sdk.calls.list({
          filter: {
            since: input.since,
          },
          options: {
            details: false,
          },
        }),
    ),
  command =>
    command(
      {
        words: ['calls', 'get'],
        input: {
          id: {
            kind: 'positional',
            type: 'string',
            presence: { kind: 'required' },
          },
        },
        output: 'json',
        exits: [],
      },
      (sdk, input) =>
        sdk.calls.get(input.id, {
          details: true,
        }),
    ),
)
`

const ONE_OBJECT = `        sdk.calls.list({
          filter: {
            since: input.since,
          },
          options: {
            details: false,
          },
        }),
`

const WITH_CLOCK = `    createCalls(
      {
        account: config.account,
      },
      { ports: { clock: createStandardClock() } },
    ),
`

const OPENCLI = `{
  "opencli": "0.1",
  "info": {
    "title": "calls"
  },
  "command": {
    "name": "calls",
    "description": "Reads phone calls.",
    "options": [
      {
        "name": "--account",
        "description": "The account to read. Read from CALLS_ACCOUNT when absent.",
        "required": false,
        "arguments": [
          {
            "name": "account",
            "required": true
          }
        ],
        "metadata": []
      }
    ],
    "arguments": [],
    "commands": [
      {
        "name": "calls",
        "description": "Reads calls.",
        "options": [],
        "arguments": [],
        "commands": [
          {
            "name": "list",
            "description": "Lists calls.",
            "options": [
              {
                "name": "--since",
                "description": "First day.",
                "required": true,
                "arguments": [
                  {
                    "name": "since",
                    "required": true
                  }
                ],
                "metadata": []
              }
            ],
            "arguments": [],
            "commands": []
          },
          {
            "name": "get",
            "description": "Prints one call.",
            "options": [],
            "arguments": [
              {
                "name": "id",
                "description": "The call.",
                "required": true,
                "metadata": []
              }
            ],
            "commands": []
          }
        ]
      }
    ],
    "exitCodes": [
      {
        "code": 0,
        "description": "success"
      },
      {
        "code": 1,
        "description": "failed"
      },
      {
        "code": 3,
        "description": "not-found"
      },
      {
        "code": 64,
        "description": "usage"
      },
      {
        "code": 141,
        "description": "broken-pipe"
      }
    ]
  }
}
`

const STATED_PRESENCES = `        input: {
          account: {
            kind: 'positional',
            type: 'string',
            presence: { kind: 'required' },
          },
          limit: {
            kind: 'option',
            flag: '--limit',
            type: 'number',
            presence: { kind: 'defaulted', value: 20 },
          },
          since: {
            kind: 'option',
            flag: '--since',
            type: 'string',
            presence: { kind: 'optional' },
          },
        },
`

const DOCUMENTED_PRESENCES = `            "options": [
              {
                "name": "--limit",
                "description": "How many calls.",
                "required": false,
                "arguments": [
                  {
                    "name": "limit",
                    "required": true
                  }
                ],
                "metadata": [
                  {
                    "name": "default",
                    "value": 20
                  }
                ]
              },
              {
                "name": "--since",
                "description": "First day.",
                "required": false,
                "arguments": [
                  {
                    "name": "since",
                    "required": true
                  }
                ],
                "metadata": []
              }
            ],
            "arguments": [
              {
                "name": "account",
                "description": "Whose calls.",
                "required": true,
                "metadata": []
              }
            ],
`

const CALL: CompileCall = { directory: 'packages/calls-cli', output: 'packages/calls-cli/src', mapping: CALLS_MAPPING }

const SDK_MANIFEST = '{"name":"@example/calls-sdk","type":"module","exports":{".":{"source":"./src/index.ts"}}}'

describe('compiling a mapping', () => {
  let tree: Tree
  let texts: readonly unknown[]
  let again: readonly unknown[]
  let oneObject: string
  let clocked: string
  let recent: string

  beforeAll(() => {
    const encoder = new TextEncoder()
    const decoder = new TextDecoder()
    tree = {
      entries: [
        {
          path: 'packages/calls-cli/package.json',
          kind: 'file',
          content: encoder.encode('{"name":"@example/calls-cli","version":"1.0.0"}'),
          executable: false,
          links: 1,
        },
        { path: 'packages/calls-cli/node_modules/@example/calls-sdk', kind: 'symlink', target: '../../../calls-sdk' },
        { path: 'packages/calls-sdk/package.json', kind: 'file', content: encoder.encode(SDK_MANIFEST), executable: false, links: 1 },
        { path: 'packages/calls-sdk/src/index.ts', kind: 'file', content: encoder.encode(CALLS_SDK), executable: false, links: 1 },
      ],
    }
    const compiled = compile(tree, CALL)
    assert(compiled.ok, 'the mapping is refused')
    texts = compiled.value.map(({ path, bytes }) => ({ path, text: decoder.decode(bytes) }))
    const second = compile(tree, CALL)
    assert(second.ok, 'the mapping is refused the second time')
    again = second.value.map(({ path, bytes }) => ({ path, text: decoder.decode(bytes) }))
    const list = compile(tree, { ...CALL, mapping: { ...CALLS_MAPPING, commands: [LIST] } })
    assert(list.ok, 'the mapping with one command is refused')
    oneObject = list.value.map(({ bytes }) => decoder.decode(bytes)).join('')
    const presences = compile(tree, { ...CALL, mapping: { ...CALLS_MAPPING, commands: [RECENT] } })
    assert(presences.ok, 'the mapping with the three presences is refused')
    recent = presences.value.map(({ bytes }) => decoder.decode(bytes)).join('')
    const withClock = compile(
      {
        entries: [
          ...tree.entries.slice(0, 3),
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
      },
      CALL,
    )
    assert(withClock.ok, 'the mapping of the sdk with a clock is refused')
    clocked = withClock.value.map(({ bytes }) => decoder.decode(bytes)).join('')
  })

  it('compiling the calls mapping returns the cli.ts and opencli document written out in the spec', () => {
    expect(texts).toStrictEqual([
      { path: 'packages/calls-cli/src/cli.opencli.json', text: OPENCLI },
      { path: 'packages/calls-cli/src/cli.ts', text: CLI_SOURCE },
    ])
  })

  it('compiling the same mapping twice returns byte-identical outputs', () => {
    expect(again).toStrictEqual([
      { path: 'packages/calls-cli/src/cli.opencli.json', text: OPENCLI },
      { path: 'packages/calls-cli/src/cli.ts', text: CLI_SOURCE },
    ])
  })

  it('a command whose arguments are an empty list compiles to a call passing one object', () => {
    expect(oneObject).toContain(ONE_OBJECT)
  })

  it('a mapping with a required, a defaulted and an optional input compiles to a cli.ts that states each presence', () => {
    expect(recent).toContain(STATED_PRESENCES)
  })

  it('the opencli document marks a defaulted and an optional input as not required and carries the default as metadata', () => {
    expect(recent).toContain(DOCUMENTED_PRESENCES)
  })

  it('an sdk that takes a clock port is created with the standard clock', () => {
    expect(clocked).toContain(WITH_CLOCK)
  })

  it('a package with no package.json is refused naming its directory', () => {
    expect(compile(tree, { ...CALL, directory: 'packages/absent' })).toMatchObject({
      ok: false,
      error: { diagnostics: [{ path: 'packages/absent', message: "the cli's package.json is missing or names no package" }] },
    })
  })
})
