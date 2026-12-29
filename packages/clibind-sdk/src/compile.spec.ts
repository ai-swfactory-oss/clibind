import type { Tree } from '@ai-swfactory-oss/files'
import { assert, beforeAll, describe, expect, it } from 'vitest'

import { BY_STATE, CALLS_MAPPING, CALLS_SDK, LIST, RECENT } from '../tests/calls'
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
        kind: 'option',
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

const WITH_REPORT = `  (config, report) =>
    createCalls(
      {
        account: config.account,
      },
      { onProgress: report },
    ),
  (command, stream) =>
    stream(
      {
        words: ['calls', 'watch'],
        input: {},
        output: 'line-stream',
        exits: [],
      },
      sdk => sdk.calls.watch(),
    ),
)
`

const OPENCLI = `{
  "opencli": "0.1",
  "info": {
    "title": "calls"
  },
  "command": {
    "name": "calls",
    "description": "Reads phone calls.",
    "hidden": false,
    "options": [
      {
        "name": "--account",
        "description": "The account to read. Read from CALLS_ACCOUNT when absent.",
        "hidden": false,
        "required": false,
        "arguments": [
          {
            "name": "account",
            "required": true,
            "acceptedValues": []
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
        "hidden": false,
        "options": [],
        "arguments": [],
        "commands": [
          {
            "name": "list",
            "description": "Lists calls.",
            "hidden": false,
            "options": [
              {
                "name": "--since",
                "description": "First day.",
                "hidden": false,
                "required": true,
                "arguments": [
                  {
                    "name": "since",
                    "required": true,
                    "acceptedValues": []
                  }
                ],
                "metadata": []
              }
            ],
            "arguments": [],
            "commands": [],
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
          },
          {
            "name": "get",
            "description": "Prints one call.",
            "hidden": false,
            "options": [],
            "arguments": [
              {
                "name": "id",
                "description": "The call.",
                "hidden": false,
                "required": true,
                "acceptedValues": [],
                "metadata": []
              }
            ],
            "commands": [],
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
                "code": 64,
                "description": "usage"
              },
              {
                "code": 141,
                "description": "broken-pipe"
              }
            ]
          }
        ],
        "exitCodes": []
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
    ],
    "metadata": []
  }
}
`

const STATED_SETTING = `    globals: {
      account: {
        kind: 'environment',
        env: 'CALLS_ACCOUNT',
        type: 'string',
        presence: { kind: 'required' },
      },
    },
`

const DOCUMENTED_SETTING = `{
  "opencli": "0.1",
  "info": {
    "title": "calls"
  },
  "command": {
    "name": "calls",
    "description": "Reads phone calls.",
    "hidden": false,
    "options": [],
    "arguments": [],
    "commands": [
      {
        "name": "calls",
        "description": "Reads calls.",
        "hidden": false,
        "options": [],
        "arguments": [],
        "commands": [
          {
            "name": "by-state",
            "description": "Lists the calls in one state.",
            "hidden": false,
            "options": [
              {
                "name": "--state",
                "description": "Which calls.",
                "hidden": false,
                "required": false,
                "arguments": [
                  {
                    "name": "state",
                    "required": true,
                    "acceptedValues": [
                      "open",
                      "closed"
                    ]
                  }
                ],
                "metadata": [
                  {
                    "name": "default",
                    "value": "open"
                  }
                ]
              }
            ],
            "arguments": [],
            "commands": [],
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
                "code": 64,
                "description": "usage"
              },
              {
                "code": 141,
                "description": "broken-pipe"
              }
            ]
          }
        ],
        "exitCodes": []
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
        "code": 64,
        "description": "usage"
      },
      {
        "code": 141,
        "description": "broken-pipe"
      }
    ],
    "metadata": [
      {
        "name": "environment",
        "value": {
          "name": "CALLS_ACCOUNT",
          "description": "The account to read.",
          "hidden": false,
          "required": true,
          "acceptedValues": [],
          "metadata": []
        }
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
                "hidden": false,
                "required": false,
                "arguments": [
                  {
                    "name": "limit",
                    "required": true,
                    "acceptedValues": []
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
                "hidden": false,
                "required": false,
                "arguments": [
                  {
                    "name": "since",
                    "required": true,
                    "acceptedValues": []
                  }
                ],
                "metadata": []
              }
            ],
            "arguments": [
              {
                "name": "account",
                "description": "Whose calls.",
                "hidden": false,
                "required": true,
                "acceptedValues": [],
                "metadata": []
              }
            ],
`

const STATED_CHOICE = `          state: {
            kind: 'option',
            flag: '--state',
            type: {
              kind: 'choice',
              values: ['open', 'closed'],
            },
            presence: { kind: 'defaulted', value: 'open' },
          },
`

const DOCUMENTED_CHOICE = `                "arguments": [
                  {
                    "name": "state",
                    "required": true,
                    "acceptedValues": [
                      "open",
                      "closed"
                    ]
                  }
                ],
`

const STATED_LONG_CHOICE = `            type: {
              kind: 'choice',
              values: [
                'the-first-of-the-long-words',
                'the-second-of-the-long-words',
                'the-third-of-the-long-words',
                'the-fourth-of-the-long-words',
                'the-fifth-of-the-long-words',
              ],
            },
`

const STATED_GLOBAL_SWITCH = `    globals: {
      account: {
        kind: 'option',
        flag: '--account',
        env: 'CALLS_ACCOUNT',
        type: 'string',
        presence: { kind: 'required' },
      },
      verbose: {
        kind: 'switch',
        flag: '--verbose',
        env: 'CALLS_VERBOSE',
        default: false,
        negation: { kind: 'flag', flag: '--quiet' },
      },
    },
  },
  config =>
    createCalls({
      account: config.account,
      verbose: config.verbose,
    }),
`

const STATED_SWITCH = `          details: {
            kind: 'switch',
            flag: '--details',
            default: true,
            negation: { kind: 'flag', flag: '--no-details' },
          },
`

const DOCUMENTED_GLOBAL_SWITCH = `      {
        "name": "--verbose",
        "description": "Say more. Read from CALLS_VERBOSE when absent.",
        "hidden": false,
        "required": false,
        "arguments": [],
        "metadata": [
          {
            "name": "negation",
            "value": "--quiet"
          }
        ]
      }
`

const DOCUMENTED_SWITCH = `              {
                "name": "--details",
                "description": "Print details.",
                "hidden": false,
                "required": false,
                "arguments": [],
                "metadata": [
                  {
                    "name": "negation",
                    "value": "--no-details"
                  },
                  {
                    "name": "default",
                    "value": true
                  }
                ]
              }
`

const DOCUMENTED_HIDDEN = `          {
            "name": "recent",
            "description": "Lists recent calls.",
            "hidden": true,
            "options": [
              {
                "name": "--limit",
                "description": "How many calls.",
                "hidden": true,
                "required": false,
                "arguments": [
                  {
                    "name": "limit",
                    "required": true,
                    "acceptedValues": []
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
                "hidden": false,
                "required": false,
                "arguments": [
                  {
                    "name": "since",
                    "required": true,
                    "acceptedValues": []
                  }
                ],
                "metadata": []
              }
            ],
            "arguments": [
              {
                "name": "account",
                "description": "Whose calls.",
                "hidden": false,
                "required": true,
                "acceptedValues": [],
                "metadata": []
              }
            ],
            "commands": [],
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
                "code": 4,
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
        ],
        "exitCodes": []
      }
    ],
`

const HIDDEN_GROUP = `        "name": "calls",
        "description": "Reads calls.",
        "hidden": true,
`

const CALL: CompileCall = { directory: 'packages/calls-cli', output: 'packages/calls-cli/src', mapping: CALLS_MAPPING }

const SDK_MANIFEST = '{"name":"@example/calls-sdk","type":"module","exports":{".":{"source":"./src/index.ts"}}}'

describe('compiling a mapping', () => {
  let tree: Tree
  let texts: readonly unknown[]
  let again: readonly unknown[]
  let oneObject: string
  let clocked: string
  let reporting: string
  let recent: string
  let byState: string
  let longChoice: string
  let settingDocument: string
  let settingSource: string
  let switched: string
  let hidden: string
  let hiddenGroup: string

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
    const choice = compile(tree, { ...CALL, mapping: { ...CALLS_MAPPING, commands: [BY_STATE] } })
    assert(choice.ok, 'the mapping with a choice is refused')
    byState = choice.value.map(({ bytes }) => decoder.decode(bytes)).join('')
    const long = compile(tree, {
      ...CALL,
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
                type: {
                  kind: 'choice',
                  values: [
                    'the-first-of-the-long-words',
                    'the-second-of-the-long-words',
                    'the-third-of-the-long-words',
                    'the-fourth-of-the-long-words',
                    'the-fifth-of-the-long-words',
                  ],
                },
                presence: { kind: 'required' },
                description: 'First day.',
                hidden: false,
              },
            ],
          },
        ],
      },
    })
    assert(long.ok, 'the mapping with a long choice is refused')
    longChoice = long.value.map(({ bytes }) => decoder.decode(bytes)).join('')
    const environment = compile(tree, {
      ...CALL,
      mapping: {
        ...CALLS_MAPPING,
        globals: [
          {
            kind: 'environment',
            env: 'CALLS_ACCOUNT',
            field: ['account'],
            type: 'string',
            presence: { kind: 'required' },
            description: 'The account to read.',
          },
        ],
        commands: [BY_STATE],
      },
    })
    assert(environment.ok, 'the mapping with an environment global is refused')
    const written = environment.value.map(({ bytes }) => decoder.decode(bytes))
    settingDocument = written.slice(0, 1).join('')
    settingSource = written.slice(1).join('')
    const withHidden = compile(tree, {
      ...CALL,
      mapping: {
        ...CALLS_MAPPING,
        commands: [
          LIST,
          {
            ...RECENT,
            hidden: true,
            input: RECENT.input.map(input => ({ ...input, hidden: input.kind === 'option' && input.flag === '--limit' })),
            exits: { 'not-found': 4 },
          },
        ],
      },
    })
    assert(withHidden.ok, 'the mapping with a hidden command is refused')
    hidden = withHidden.value.map(({ bytes }) => decoder.decode(bytes)).join('')
    const allHidden = compile(tree, { ...CALL, mapping: { ...CALLS_MAPPING, commands: [{ ...LIST, hidden: true }] } })
    assert(allHidden.ok, 'the mapping whose commands are all hidden is refused')
    hiddenGroup = allHidden.value.map(({ bytes }) => decoder.decode(bytes)).join('')
    const withSwitches = compile(
      {
        entries: [
          ...tree.entries.slice(0, 3),
          {
            path: 'packages/calls-sdk/src/index.ts',
            kind: 'file',
            content: encoder.encode(
              CALLS_SDK.replace(
                '(config: { readonly account: string })',
                '(config: { readonly account: string; readonly verbose: boolean })',
              ),
            ),
            executable: false,
            links: 1,
          },
        ],
      },
      {
        ...CALL,
        mapping: {
          ...CALLS_MAPPING,
          globals: [
            ...CALLS_MAPPING.globals,
            {
              kind: 'switch',
              flag: '--verbose',
              env: 'CALLS_VERBOSE',
              field: ['verbose'],
              default: false,
              negation: { kind: 'flag', flag: '--quiet' },
              description: 'Say more.',
            },
          ],
          commands: [
            {
              ...LIST,
              input: [
                ...LIST.input,
                {
                  kind: 'switch',
                  flag: '--details',
                  field: ['options', 'details'],
                  default: true,
                  negation: { kind: 'flag', flag: '--no-details' },
                  description: 'Print details.',
                  hidden: false,
                },
              ],
              constants: [],
            },
          ],
        },
      },
    )
    assert(withSwitches.ok, 'the mapping with switches is refused')
    switched = withSwitches.value.map(({ bytes }) => decoder.decode(bytes)).join('')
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
    const withReport = compile(
      {
        entries: [
          ...tree.entries.slice(0, 3),
          {
            path: 'packages/calls-sdk/src/index.ts',
            kind: 'file',
            content: encoder.encode(
              CALLS_SDK.replace(
                '(config: { readonly account: string })',
                '(config: { readonly account: string }, options: { readonly onProgress: (message: string) => void })',
              ).replace('readonly count: () => Promise<number>', 'readonly watch: () => AsyncIterable<Result<string, NotFound>>'),
            ),
            executable: false,
            links: 1,
          },
        ],
      },
      {
        ...CALL,
        mapping: {
          ...CALLS_MAPPING,
          sdk: { package: '@example/calls-sdk', create: 'createCalls', report: { kind: 'option', name: 'onProgress' } },
          commands: [
            {
              ...LIST,
              words: ['calls', 'watch'],
              operation: ['calls', 'watch'],
              input: [],
              constants: [],
              output: 'line-stream',
              exits: {},
            },
          ],
        },
      },
    )
    assert(withReport.ok, 'the mapping of the sdk that reports is refused')
    reporting = withReport.value.map(({ bytes }) => decoder.decode(bytes)).join('')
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

  it('an option with a choice compiles to a cli.ts that lists its words', () => {
    expect(byState).toContain(STATED_CHOICE)
  })

  it('a choice too long for one line lists each word on a line of its own', () => {
    expect(longChoice).toContain(STATED_LONG_CHOICE)
  })

  it('the opencli document lists the accepted words of a choice', () => {
    expect(byState).toContain(DOCUMENTED_CHOICE)
  })

  it('an environment global compiles to a cli.ts that names its variable and no flag', () => {
    expect(settingSource).toContain(STATED_SETTING)
  })

  it('the opencli document lists an environment global as metadata of the root command and not as an option', () => {
    expect(settingDocument).toBe(DOCUMENTED_SETTING)
  })

  it('a global switch compiles to a cli.ts that names its flag, its negation and its variable', () => {
    expect(switched).toContain(STATED_GLOBAL_SWITCH)
  })

  it('a switch of a command compiles to a cli.ts that states its default and its negation', () => {
    expect(switched).toContain(STATED_SWITCH)
  })

  it('the opencli document lists the exit codes of each command and marks a hidden command and a hidden input', () => {
    expect(hidden).toContain(DOCUMENTED_HIDDEN)
  })

  it('a group whose commands are all hidden is marked as hidden', () => {
    expect(hiddenGroup).toContain(HIDDEN_GROUP)
  })

  it('the opencli document lists the negation of a switch', () => {
    expect(switched).toContain(DOCUMENTED_SWITCH)
  })

  it('the opencli document lists a global switch with its variable and its negation', () => {
    expect(switched).toContain(DOCUMENTED_GLOBAL_SWITCH)
  })

  it('an sdk that takes a clock port is created with the standard clock', () => {
    expect(clocked).toContain(WITH_CLOCK)
  })

  it('an sdk with a report option is created with the function of the runtime', () => {
    expect(reporting).toContain(WITH_REPORT)
  })

  it('a package with no package.json is refused naming its directory', () => {
    expect(compile(tree, { ...CALL, directory: 'packages/absent' })).toMatchObject({
      ok: false,
      error: { diagnostics: [{ path: 'packages/absent', message: "the cli's package.json is missing or names no package" }] },
    })
  })
})
