import { createMemoryFiles } from '@ai-swfactory-oss/files/memory'
import { createMemoryOwnProcess } from '@ai-swfactory-oss/process/memory'
import type { TerminalStream } from '@ai-swfactory-oss/terminal'
import { createMemoryTerminal } from '@ai-swfactory-oss/terminal/memory'
import { assert, beforeAll, describe, expect, it } from 'vitest'

import { createClibindRuntime } from './main'

interface Case {
  readonly name: string
  readonly argv: readonly string[]
  readonly closed: readonly TerminalStream[]
}

const CASES: readonly Case[] = [
  { name: 'list', argv: ['calls', 'list', '42', '--limit', '5', '--missed'], closed: [] },
  { name: 'switch absent', argv: ['calls', 'list', 'acme', '--limit', '5'], closed: [] },
  { name: 'calls', argv: ['calls'], closed: [] },
  { name: 'dashed argument', argv: ['calls', 'get', '--', '-call-1'], closed: [] },
  { name: 'help argument', argv: ['calls', 'get', '--', '--help'], closed: [] },
  { name: 'lines', argv: ['numbers', 'list'], closed: [] },
  { name: 'exit code', argv: ['numbers', 'release'], closed: [] },
  { name: 'json failure', argv: ['calls', 'lost'], closed: [] },
  { name: 'text failure', argv: ['numbers', 'lost'], closed: [] },
  { name: 'mistyped', argv: ['calls', 'list', 'acme', '--limit', 'five', '--account', 'closed'], closed: [] },
  { name: 'unlisted', argv: ['calls', 'sort', '--state', 'Open', '--account', 'closed'], closed: [] },
  { name: 'unknown command', argv: ['numbers', 'delete', '--account', 'closed'], closed: [] },
  { name: 'refused config', argv: ['calls', '--account', 'closed'], closed: [] },
  { name: 'crash', argv: ['calls', 'crash'], closed: [] },
  { name: 'broken pipe', argv: ['calls'], closed: ['stdout'] },
  { name: 'closed stderr', argv: ['numbers', 'lost'], closed: ['stderr'] },
  { name: 'version', argv: ['--version', '--account', 'closed'], closed: [] },
]

describe('main', () => {
  let runs: Readonly<Record<string, unknown>>

  beforeAll(async () => {
    const created = createMemoryFiles({
      entries: [
        {
          path: 'calls/package.json',
          kind: 'file',
          content: btoa('{"name":"calls","version":"1.2.3"}'),
          executable: false,
          links: 1,
        },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    const { files } = created
    const entries = await Promise.all(
      CASES.map(async ({ name, argv, closed }) => {
        const terminal = createMemoryTerminal({ input: '', output: [], closed, writes: { kind: 'immediate' } })
        const process = createMemoryOwnProcess({ exitCodes: [] })
        await createClibindRuntime({ ports: { terminal, process, files } }).main(
          {
            argv,
            env: { CALLS_ACCOUNT: 'acme' },
            versionFrom: { packageName: 'calls', fromPath: 'calls/dist/cli.js' },
            opencli: {
              opencli: '0.1',
              info: { title: 'calls' },
              command: {
                name: 'calls',
                description: 'Reads calls.',
                hidden: false,
                options: [],
                arguments: [],
                commands: [],
                exitCodes: [],
                metadata: [],
              },
            },
            globals: {
              account: { kind: 'option', flag: '--account', env: 'CALLS_ACCOUNT', type: 'string', presence: { kind: 'required' } },
            },
          },
          config =>
            config.account === 'closed'
              ? { ok: false, error: { kind: 'bad-account', message: 'the account closed cannot be used' } }
              : { ok: true, value: config },
          command =>
            command({ words: ['calls'], input: {}, output: 'json', exits: [] }, async sdk => ({
              ok: true,
              value: await Promise.resolve(sdk),
            })),
          command =>
            command(
              {
                words: ['calls', 'list'],
                input: {
                  account: { kind: 'positional', type: 'string', presence: { kind: 'required' } },
                  limit: { kind: 'option', flag: '--limit', type: 'number', presence: { kind: 'required' } },
                  missed: { kind: 'switch', flag: '--missed', default: false, negation: { kind: 'none' } },
                },
                output: 'json',
                exits: [],
              },
              async (_, input) => ({ ok: true, value: await Promise.resolve(input) }),
            ),
          command =>
            command(
              {
                words: ['calls', 'get'],
                input: { id: { kind: 'positional', type: 'string', presence: { kind: 'required' } } },
                output: 'json',
                exits: [],
              },
              async (_, input) => ({ ok: true, value: await Promise.resolve(input.id) }),
            ),
          command =>
            command(
              {
                words: ['calls', 'sort'],
                input: {
                  state: {
                    kind: 'option',
                    flag: '--state',
                    type: { kind: 'choice', values: ['open', 'closed'] },
                    presence: { kind: 'required' },
                  },
                },
                output: 'json',
                exits: [],
              },
              async (_, input) => ({ ok: true, value: await Promise.resolve(input.state) }),
            ),
          command =>
            command({ words: ['calls', 'lost'], input: {}, output: 'json', exits: [] }, async () => ({
              ok: false,
              error: await Promise.resolve({ kind: 'not-found', message: 'there is no such call', id: 'call-9' }),
            })),
          command =>
            command({ words: ['calls', 'crash'], input: {}, output: 'json', exits: [] }, async () => {
              await Promise.resolve()
              throw new Error('a secret detail')
            }),
          command =>
            command({ words: ['numbers', 'list'], input: {}, output: 'lines', exits: [] }, async () => ({
              ok: true,
              value: await Promise.resolve(['+15550100', '+15550101']),
            })),
          command =>
            command({ words: ['numbers', 'release'], input: {}, output: 'exit-code', exits: [] }, async () => ({
              ok: true,
              value: await Promise.resolve(null),
            })),
          command =>
            command({ words: ['numbers', 'lost'], input: {}, output: 'exit-code', exits: [] }, async () => ({
              ok: false,
              error: await Promise.resolve({ kind: 'offline', message: 'the exchange is offline' }),
            })),
        )
        return [name, { exitCodes: process.state().exitCodes, output: terminal.state().output }] as const
      }),
    )
    runs = Object.fromEntries(entries)
  })

  it('a command declaring a string positional, a number option and a switch receives those values with those types', () => {
    expect(runs.list).toStrictEqual({
      exitCodes: [0],
      output: [{ stream: 'stdout', text: '{"account":"42","limit":5,"missed":true}\n' }],
    })
  })

  it('a switch that is not given is false', () => {
    expect(runs['switch absent']).toStrictEqual({
      exitCodes: [0],
      output: [{ stream: 'stdout', text: '{"account":"acme","limit":5,"missed":false}\n' }],
    })
  })

  it('with commands calls and calls list declared, argv calls runs calls with the sdk made from the config', () => {
    expect(runs.calls).toStrictEqual({ exitCodes: [0], output: [{ stream: 'stdout', text: '{"account":"acme"}\n' }] })
  })

  it('calls get -- -call-1 passes -call-1 as the id', () => {
    expect(runs['dashed argument']).toStrictEqual({ exitCodes: [0], output: [{ stream: 'stdout', text: '"-call-1"\n' }] })
  })

  it('after a double dash a flag of the runtime is a positional', () => {
    expect(runs['help argument']).toStrictEqual({ exitCodes: [0], output: [{ stream: 'stdout', text: '"--help"\n' }] })
  })

  it('a lines result is written to stdout as one line per string', () => {
    expect(runs.lines).toStrictEqual({ exitCodes: [0], output: [{ stream: 'stdout', text: '+15550100\n+15550101\n' }] })
  })

  it('main records its exit code in a memory own process', () => {
    expect(runs['exit code']).toStrictEqual({ exitCodes: [0], output: [] })
  })

  it('a failure in the json form writes its kind, message and other fields under error to stderr', () => {
    expect(runs['json failure']).toStrictEqual({
      exitCodes: [1],
      output: [{ stream: 'stderr', text: '{"error":{"kind":"not-found","message":"there is no such call","id":"call-9"}}\n' }],
    })
  })

  it('a failure whose kind declares no code writes its message to stderr and exits 1', () => {
    expect(runs['text failure']).toStrictEqual({ exitCodes: [1], output: [{ stream: 'stderr', text: 'the exchange is offline\n' }] })
  })

  it('a number option given a non-number writes the usage message to stderr, exits 64 and calls no operation', () => {
    expect(runs.mistyped).toStrictEqual({
      exitCodes: [64],
      output: [{ stream: 'stderr', text: "the option --limit takes a number, not 'five'\n" }],
    })
  })

  it('an option given a word outside its choice exits 64 and creates no sdk', () => {
    expect(runs.unlisted).toStrictEqual({
      exitCodes: [64],
      output: [{ stream: 'stderr', text: "the option --state takes one of 'open', 'closed', not 'Open'\n" }],
    })
  })

  it('an argv that matches no command is a usage error and creates no sdk', () => {
    expect(runs['unknown command']).toStrictEqual({
      exitCodes: [64],
      output: [{ stream: 'stderr', text: "no command matches 'numbers delete'\n" }],
    })
  })

  it('a createSdk that refuses its config writes the message to stderr and exits 64', () => {
    expect(runs['refused config']).toStrictEqual({
      exitCodes: [64],
      output: [{ stream: 'stderr', text: 'the account closed cannot be used\n' }],
    })
  })

  it('an operation whose promise rejects writes the fixed defect message to stderr and exits 1', () => {
    expect(runs.crash).toStrictEqual({
      exitCodes: [1],
      output: [{ stream: 'stderr', text: 'the command stopped on an unexpected error\n' }],
    })
  })

  it('a broken pipe while writing a result exits 141', () => {
    expect(runs['broken pipe']).toStrictEqual({ exitCodes: [141], output: [] })
  })

  it('a failure keeps its exit code when stderr is closed', () => {
    expect(runs['closed stderr']).toStrictEqual({ exitCodes: [1], output: [] })
  })

  it('--version prints the version to stdout, exits 0 and creates no sdk', () => {
    expect(runs.version).toStrictEqual({ exitCodes: [0], output: [{ stream: 'stdout', text: '1.2.3\n' }] })
  })
})

const SETTING_CASES: readonly { readonly argv: readonly string[]; readonly env: Readonly<Record<string, string>> }[] = [
  { argv: ['calls'], env: { CALLS_PIN: 'a-secret' } },
  { argv: ['numbers'], env: {} },
  { argv: ['calls'], env: { CALLS_PIN: '42' } },
]

describe('main with a setting that is read only from the environment', () => {
  let mistyped: readonly unknown[]
  let unknown: readonly unknown[]
  let given: readonly unknown[]

  beforeAll(async () => {
    const created = createMemoryFiles({ entries: [] })
    assert(created.kind === 'files', 'the empty tree is refused')
    const { files } = created
    const runs = await Promise.all(
      SETTING_CASES.map(async ({ argv, env }) => {
        const terminal = createMemoryTerminal({ input: '', output: [], closed: [], writes: { kind: 'immediate' } })
        const process = createMemoryOwnProcess({ exitCodes: [] })
        await createClibindRuntime({ ports: { terminal, process, files } }).main(
          {
            argv,
            env,
            versionFrom: { packageName: 'calls', fromPath: 'calls/dist/cli.js' },
            opencli: {
              opencli: '0.1',
              info: { title: 'calls' },
              command: {
                name: 'calls',
                description: 'Reads calls.',
                hidden: false,
                options: [],
                arguments: [],
                commands: [],
                exitCodes: [],
                metadata: [],
              },
            },
            globals: { pin: { kind: 'environment', env: 'CALLS_PIN', type: 'number', presence: { kind: 'required' } } },
          },
          config => ({ ok: true, value: config }),
          command =>
            command({ words: ['calls'], input: {}, output: 'json', exits: [] }, async sdk => ({
              ok: true,
              value: await Promise.resolve(sdk),
            })),
        )
        return { exitCodes: process.state().exitCodes, output: terminal.state().output }
      }),
    )
    mistyped = runs.slice(0, 1)
    unknown = runs.slice(1, 2)
    given = runs.slice(2)
  })

  it('a number environment global given a non-number exits 64 and the message does not contain the value', () => {
    expect(mistyped).toStrictEqual([
      { exitCodes: [64], output: [{ stream: 'stderr', text: 'the environment variable CALLS_PIN does not hold a number\n' }] },
    ])
  })

  it('an unknown command with a required global missing exits 64 with a message naming the command', () => {
    expect(unknown).toStrictEqual([{ exitCodes: [64], output: [{ stream: 'stderr', text: "no command matches 'numbers'\n" }] }])
  })

  it('a number environment global reaches the sdk as a number', () => {
    expect(given).toStrictEqual([{ exitCodes: [0], output: [{ stream: 'stdout', text: '{"pin":42}\n' }] }])
  })
})

const STREAM_CASES: readonly Case[] = [
  { name: 'reported', argv: ['calls', 'count'], closed: [] },
  { name: 'reported failure', argv: ['calls', 'lost'], closed: [] },
  { name: 'reported to nobody', argv: ['calls', 'count'], closed: ['stderr'] },
  { name: 'followed', argv: ['calls', 'follow'], closed: [] },
  { name: 'closed', argv: ['calls', 'follow'], closed: ['stdout'] },
  { name: 'failed part way', argv: ['calls', 'break'], closed: [] },
  { name: 'empty', argv: ['calls', 'none'], closed: [] },
  { name: 'json', argv: ['calls', 'export'], closed: [] },
]

describe('main with progress and streams', () => {
  let runs: Readonly<Record<string, unknown>>

  beforeAll(async () => {
    const created = createMemoryFiles({ entries: [] })
    assert(created.kind === 'files', 'the empty tree is refused')
    const { files } = created
    const entries = await Promise.all(
      STREAM_CASES.map(async ({ name, argv, closed }) => {
        const terminal = createMemoryTerminal({ input: '', output: [], closed, writes: { kind: 'immediate' } })
        const process = createMemoryOwnProcess({ exitCodes: [] })
        const writtenBeforeRead: number[] = []
        const reports: ((message: string) => void)[] = []
        await createClibindRuntime({ ports: { terminal, process, files } }).main(
          {
            argv,
            env: {},
            versionFrom: { packageName: 'calls', fromPath: 'calls/dist/cli.js' },
            opencli: {
              opencli: '0.1',
              info: { title: 'calls' },
              command: {
                name: 'calls',
                description: 'Reads calls.',
                hidden: false,
                options: [],
                arguments: [],
                commands: [],
                exitCodes: [],
                metadata: [],
              },
            },
            globals: {},
          },
          (config, report) => {
            reports.push(report)
            return { ok: true, value: config }
          },
          command =>
            command({ words: ['calls', 'count'], input: {}, output: 'json', exits: [] }, async () => {
              reports.forEach(report => {
                report('reading page 1')
              })
              await Promise.resolve()
              reports.forEach(report => {
                report('reading page 2')
              })
              return { ok: true, value: 2 }
            }),
          command =>
            command({ words: ['calls', 'lost'], input: {}, output: 'lines', exits: [] }, async () => {
              reports.forEach(report => {
                report('reading page 1')
              })
              await Promise.resolve()
              return { ok: false, error: { kind: 'not-found', message: 'there is no such call' } }
            }),
          (_, stream) =>
            stream({ words: ['calls', 'follow'], input: {}, output: 'line-stream', exits: [] }, async function* () {
              await Promise.resolve()
              writtenBeforeRead.push(terminal.state().output.length)
              yield { ok: true, value: 'one' }
              writtenBeforeRead.push(terminal.state().output.length)
              yield { ok: true, value: 'two' }
              writtenBeforeRead.push(terminal.state().output.length)
              yield { ok: true, value: 'three' }
            }),
          (_, stream) =>
            stream(
              {
                words: ['calls', 'break'],
                input: {},
                output: 'line-stream',
                exits: [],
              },
              async function* () {
                await Promise.resolve()
                yield { ok: true, value: 'one' }
                yield { ok: true, value: 'two' }
                yield { ok: false, error: { kind: 'offline', message: 'the exchange is offline' } }
                yield { ok: true, value: 'three' }
              },
            ),
          (_, stream) =>
            stream({ words: ['calls', 'none'], input: {}, output: 'json-stream', exits: [] }, async function* () {
              yield* await Promise.resolve([])
            }),
          (_, stream) =>
            stream({ words: ['calls', 'export'], input: {}, output: 'json-stream', exits: [] }, async function* () {
              await Promise.resolve()
              yield { ok: true, value: { id: 'call-1' } }
              yield { ok: true, value: { id: 'call-2' } }
            }),
        )
        return [name, { exitCodes: process.state().exitCodes, output: terminal.state().output, writtenBeforeRead }] as const
      }),
    )
    runs = Object.fromEntries(entries)
  })

  it('reported messages are lines on stderr in their order, and stdout holds only the result', () => {
    expect(runs.reported).toStrictEqual({
      exitCodes: [0],
      output: [
        { stream: 'stderr', text: 'reading page 1\n' },
        { stream: 'stderr', text: 'reading page 2\n' },
        { stream: 'stdout', text: '2\n' },
      ],
      writtenBeforeRead: [],
    })
  })

  it('reported messages come before the failure message of the command', () => {
    expect(runs['reported failure']).toStrictEqual({
      exitCodes: [1],
      output: [
        { stream: 'stderr', text: 'reading page 1\n' },
        { stream: 'stderr', text: 'there is no such call\n' },
      ],
      writtenBeforeRead: [],
    })
  })

  it('messages reported to a closed stderr change neither the result nor the exit code', () => {
    expect(runs['reported to nobody']).toStrictEqual({
      exitCodes: [0],
      output: [{ stream: 'stdout', text: '2\n' }],
      writtenBeforeRead: [],
    })
  })

  it('each item of a stream is written before the next one is read', () => {
    expect(runs.followed).toStrictEqual({
      exitCodes: [0],
      output: [
        { stream: 'stdout', text: 'one\n' },
        { stream: 'stdout', text: 'two\n' },
        { stream: 'stdout', text: 'three\n' },
      ],
      writtenBeforeRead: [0, 1, 2],
    })
  })

  it('a stream that fails part way keeps its first items on stdout and exits the code of the failure', () => {
    expect(runs['failed part way']).toStrictEqual({
      exitCodes: [1],
      output: [
        { stream: 'stdout', text: 'one\n' },
        { stream: 'stdout', text: 'two\n' },
        { stream: 'stderr', text: 'the exchange is offline\n' },
      ],
      writtenBeforeRead: [],
    })
  })

  it('a stream stops being read when stdout is closed and the cli exits 141', () => {
    expect(runs.closed).toStrictEqual({ exitCodes: [141], output: [], writtenBeforeRead: [0] })
  })

  it('a stream with no items writes nothing and exits 0', () => {
    expect(runs.empty).toStrictEqual({ exitCodes: [0], output: [], writtenBeforeRead: [] })
  })

  it('each item of a json stream is one line of JSON', () => {
    expect(runs.json).toStrictEqual({
      exitCodes: [0],
      output: [
        { stream: 'stdout', text: '{"id":"call-1"}\n' },
        { stream: 'stdout', text: '{"id":"call-2"}\n' },
      ],
      writtenBeforeRead: [],
    })
  })
})

const ROOT_HELP = `Usage: notes <command> [options]

Keeps notes.

Commands:
  notes  Reads and writes notes.

Global options:
  -h, --help  Print this help.
  --version   Print the version.
  --opencli   Print the OpenCLI document.
`

const GROUP_HELP = `Usage: notes notes <command> [options]

Reads and writes notes.

Commands:
  add  Adds a note.

Global options:
  -h, --help  Print this help.
  --version   Print the version.
  --opencli   Print the OpenCLI document.
`

const NOTES_CASES: readonly (readonly string[])[] = [
  [],
  ['notes'],
  ['notes', 'remove'],
  ['notes', 'add', '--text', '--help'],
  ['notes', 'add', '--text', '-h'],
]

describe('main with a group of commands', () => {
  let bare: readonly unknown[]
  let unmatched: readonly unknown[]
  let values: readonly unknown[]

  beforeAll(async () => {
    const created = createMemoryFiles({ entries: [] })
    assert(created.kind === 'files', 'the empty tree is refused')
    const { files } = created
    const runs = await Promise.all(
      NOTES_CASES.map(async argv => {
        const terminal = createMemoryTerminal({ input: '', output: [], closed: [], writes: { kind: 'immediate' } })
        const process = createMemoryOwnProcess({ exitCodes: [] })
        await createClibindRuntime({ ports: { terminal, process, files } }).main(
          {
            argv,
            env: {},
            versionFrom: { packageName: 'notes', fromPath: 'notes/dist/cli.js' },
            opencli: {
              opencli: '0.1',
              info: { title: 'notes' },
              command: {
                name: 'notes',
                description: 'Keeps notes.',
                hidden: false,
                options: [],
                arguments: [],
                commands: [
                  {
                    name: 'notes',
                    description: 'Reads and writes notes.',
                    hidden: false,
                    options: [],
                    arguments: [],
                    commands: [
                      {
                        name: 'add',
                        description: 'Adds a note.',
                        hidden: false,
                        options: [
                          {
                            name: '--text',
                            description: 'The note.',
                            hidden: false,
                            required: true,
                            arguments: [{ name: 'text', required: true, acceptedValues: [] }],
                            metadata: [],
                          },
                        ],
                        arguments: [],
                        commands: [],
                        exitCodes: [],
                      },
                    ],
                    exitCodes: [],
                  },
                ],
                exitCodes: [],
                metadata: [],
              },
            },
            globals: {},
          },
          config => ({ ok: true, value: config }),
          command =>
            command(
              {
                words: ['notes', 'add'],
                input: { text: { kind: 'option', flag: '--text', type: 'string', presence: { kind: 'required' } } },
                output: 'json',
                exits: [],
              },
              async (_, input) => ({ ok: true, value: await Promise.resolve(input.text) }),
            ),
        )
        return { exitCodes: process.state().exitCodes, output: terminal.state().output }
      }),
    )
    bare = runs.slice(0, 2)
    unmatched = runs.slice(2, 3)
    values = runs.slice(3)
  })

  it('an argv with no words and one with only a group write that help to stderr and exit 64', () => {
    expect(bare).toStrictEqual([
      { exitCodes: [64], output: [{ stream: 'stderr', text: ROOT_HELP }] },
      { exitCodes: [64], output: [{ stream: 'stderr', text: GROUP_HELP }] },
    ])
  })

  it('a word that matches nothing in a group is a usage error that names it', () => {
    expect(unmatched).toStrictEqual([{ exitCodes: [64], output: [{ stream: 'stderr', text: "no command matches 'notes remove'\n" }] }])
  })

  it('--help right after an option that takes a value is read as that value', () => {
    expect(values).toStrictEqual([
      { exitCodes: [0], output: [{ stream: 'stdout', text: '"--help"\n' }] },
      { exitCodes: [0], output: [{ stream: 'stdout', text: '"-h"\n' }] },
    ])
  })
})

describe('main with no version to print', () => {
  let output: unknown

  beforeAll(async () => {
    const terminal = createMemoryTerminal({ input: '', output: [], closed: [], writes: { kind: 'immediate' } })
    const process = createMemoryOwnProcess({ exitCodes: [] })
    const created = createMemoryFiles({ entries: [] })
    assert(created.kind === 'files', 'the empty tree is refused')
    await createClibindRuntime({ ports: { terminal, process, files: created.files } }).main(
      {
        argv: ['--opencli'],
        env: {},
        versionFrom: { packageName: 'calls', fromPath: 'calls/dist/cli.js' },
        opencli: {
          opencli: '0.1',
          info: { title: 'calls' },
          command: {
            name: 'calls',
            description: 'Reads calls.',
            hidden: false,
            options: [],
            arguments: [],
            commands: [],
            exitCodes: [],
            metadata: [],
          },
        },
        globals: {},
      },
      () => ({ ok: false, error: { kind: 'created', message: 'the sdk was created' } }),
    )
    output = { exitCodes: process.state().exitCodes, output: terminal.state().output }
  })

  it('--opencli with no version to print writes to stderr, exits 1 and creates no sdk', () => {
    expect(output).toStrictEqual({ exitCodes: [1], output: [{ stream: 'stderr', text: "the cli's own package.json has no version\n" }] })
  })
})
