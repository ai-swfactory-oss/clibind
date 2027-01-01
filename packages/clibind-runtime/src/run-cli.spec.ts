import { createMemoryFiles } from '@ai-swfactory-oss/files/memory'
import { createMemoryOwnProcess, type MemoryOwnProcess } from '@ai-swfactory-oss/process/memory'
import type { TerminalState } from '@ai-swfactory-oss/terminal'
import { createMemoryTerminal, type MemoryTerminal } from '@ai-swfactory-oss/terminal/memory'
import { assert, beforeAll, describe, expect, it } from 'vitest'

import type { GivenOrAbsent } from './presence'
import { createCliRunner } from './run-cli'

const INSTALLED = createMemoryFiles({ entries: [] })
assert(INSTALLED.kind === 'files', 'the initial tree is refused')
const { files } = INSTALLED

const OPEN: TerminalState = { input: '', output: [], closed: [], writes: { kind: 'immediate' } }

const INPUT = { env: { CALLS_ACCOUNT: 'acme' }, versionFrom: { packageName: 'calls', fromPath: 'calls/dist/cli.js' } }

const DATA = {
  name: 'calls',
  description: 'Reads phone calls.',
  globals: { auth: { account: { string: { flag: '--account', env: 'CALLS_ACCOUNT', description: 'The account to read.' } } } },
  groups: { calls: 'Reads calls.' },
  commands: {
    calls: {
      list: {
        'calls list': {
          description: 'Lists calls.',
          input: {
            ok: { constant: { value: true as const } },
            value: { since: { 'optional-string': { flag: '--since', description: 'First day.' } } },
          },
        },
      },
      get: {
        'calls get': {
          description: 'Prints one call.',
          input: {
            '0': {
              ok: { constant: { value: false as const } },
              error: {
                kind: { 'constant-word': { lost: {} } },
                message: { string: { position: 1, description: 'The call.' } },
              },
            },
            '1': { transfer: { constant: { value: [] } } },
          },
          output: { 'exit-code': {} },
          exits: { lost: 3 },
        },
      },
    },
  },
}

interface Listed {
  readonly ok: true
  readonly value: { readonly since: GivenOrAbsent<string> }
}

interface Lost {
  readonly ok: false
  readonly error: { readonly kind: 'lost'; readonly message: string }
}

interface Calls {
  readonly calls: {
    readonly list: (answer: Listed) => Listed
    readonly get: (answer: Lost, options: { readonly transfer: never[] }) => Lost
  }
}

interface Ping {
  readonly ping: (answer: {
    readonly ok: true
    readonly value: { readonly since: GivenOrAbsent<string>; readonly until: GivenOrAbsent<string> }
  }) => Listed
}

const ECHO: Calls = { calls: { list: structuredClone, get: structuredClone } }

const PING: Ping = { ping: structuredClone }

interface Call {
  readonly call: (answer: { readonly ok: true; readonly value: { readonly day: string } }) => {
    readonly ok: true
    readonly value: { readonly day: string }
  }
}

const CALL: Call = { call: structuredClone }

let terminal: MemoryTerminal
let process: MemoryOwnProcess

describe('a command of a CLI file', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ exitCodes: [] })
    await createCliRunner({ ports: { terminal, process, files } }).runCli(
      { ...INPUT, argv: ['calls', 'list', '--since', 'monday'] },
      DATA,
      () => ({ ok: true, value: ECHO }),
    )
  })

  it('a command prints the result of the operation it names', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"since":{"kind":"given","value":"monday"}}\n' }])
  })

  it('exits 0', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

describe('a command of a CLI file with a text form and a json switch', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ exitCodes: [] })
    await createCliRunner({ ports: { terminal, process, files } }).runCli(
      { ...INPUT, argv: ['call', 'monday', '--json'] },
      {
        name: 'calls',
        description: 'Reads phone calls.',
        jsonSwitch: { flag: '--json', description: 'Print JSON.' },
        commands: {
          call: {
            call: {
              description: 'Prints one call.',
              input: {
                ok: { constant: { value: true as const } },
                value: { day: { string: { position: 1, description: 'The day.' } } },
              },
              output: { text: { line: [{ text: 'on ' }, { field: { day: {} } }] } },
            },
          },
        },
      },
      () => ({ ok: true, value: CALL }),
    )
  })

  it('the switch of the file prints JSON', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"day":"monday"}\n' }])
  })
})

describe('an operation that takes two arguments and fails', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ exitCodes: [] })
    await createCliRunner({ ports: { terminal, process, files } }).runCli({ ...INPUT, argv: ['calls', 'get', 'call-9'] }, DATA, () => ({
      ok: true,
      value: ECHO,
    }))
  })

  it('prints the message of the failure', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'call-9\n' }])
  })

  it('exits the code the file gives that failure', () => {
    expect(process.state().exitCodes).toStrictEqual([3])
  })
})

describe('an operation that fails with the json switch of the file', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ exitCodes: [] })
    await createCliRunner({ ports: { terminal, process, files } }).runCli(
      { ...INPUT, argv: ['--json', 'calls', 'get', 'call-9'] },
      { ...DATA, jsonSwitch: { flag: '--json', description: 'Print JSON.' } },
      () => ({ ok: true, value: ECHO }),
    )
  })

  it('prints the failure as JSON', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"error":{"message":"call-9","kind":"lost"}}\n' }])
  })

  it('with the json switch a failure keeps its exit code', () => {
    expect(process.state().exitCodes).toStrictEqual([3])
  })
})

describe('an SDK that refuses its config', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ exitCodes: [] })
    await createCliRunner({ ports: { terminal, process, files } }).runCli({ ...INPUT, argv: ['calls', 'list'] }, DATA, ({ auth }) => ({
      ok: false,
      error: { kind: 'closed', message: auth.account },
    }))
  })

  it('was given the config the globals fill', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'acme\n' }])
  })
})

describe('a file that is not valid', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ exitCodes: [] })
    await createCliRunner({ ports: { terminal, process, files } }).runCli(
      { ...INPUT, argv: ['ping'] },
      {
        name: 'calls',
        description: 'Reads phone calls.',
        commands: {
          ping: {
            ping: {
              description: 'Says if the service answers.',
              input: {
                ok: { constant: { value: true } },
                value: {
                  since: { 'optional-string': { flag: '--day', description: 'First day.' } },
                  until: { 'optional-string': { flag: '--day', description: 'Last day.' } },
                },
              },
            },
          },
        },
      },
      () => ({ ok: true, value: PING }),
    )
  })

  it('a flag declared twice is refused before any command runs', () => {
    expect(process.state().exitCodes).toStrictEqual([1])
  })

  it('says why once', () => {
    expect(terminal.state().output).toHaveLength(1)
  })
})
