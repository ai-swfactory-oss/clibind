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

interface Offline {
  readonly kind: 'offline'
  readonly message: string
}

type Item = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly error: Offline }

interface Feed {
  readonly calls: {
    readonly follow: (items: readonly Item[]) => AsyncIterable<Item>
    readonly export: (items: readonly Item[]) => AsyncIterable<Item>
  }
}

const FEED: Feed = { calls: { follow: ReadableStream.from.bind(ReadableStream), export: ReadableStream.from.bind(ReadableStream) } }

const FEED_DATA = {
  name: 'calls',
  description: 'Follows phone calls.',
  groups: { calls: 'Reads calls.' },
  commands: {
    calls: {
      follow: {
        'calls follow': {
          description: 'Prints each call as it arrives.',
          input: {
            '0': {
              constant: {
                value: [
                  { ok: true, value: '+15550100' },
                  { ok: true, value: '+15550101' },
                  { ok: false, error: { kind: 'offline', message: 'the exchange is offline' } },
                ],
              },
            },
          },
          output: { 'line-stream': {} },
          exits: { offline: 4 },
        },
      },
      export: {
        'calls export': {
          description: 'Prints every call as JSON.',
          input: {
            '0': {
              constant: {
                value: [
                  { ok: true, value: '+15550100' },
                  { ok: true, value: '+15550101' },
                ],
              },
            },
          },
          output: { 'json-stream': {} },
        },
      },
    },
  },
} as const

describe('a stream that ends with a failure', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ exitCodes: [] })
    await createCliRunner({ ports: { terminal, process, files } }).runCli({ ...INPUT, argv: ['calls', 'follow'] }, FEED_DATA, () => ({
      ok: true,
      value: FEED,
    }))
  })

  it('a line stream writes each item, then the message of the failure that ends it', () => {
    expect(terminal.state().output).toMatchObject([{ text: '+15550100\n' }, { text: '+15550101\n' }, { text: 'the exchange is offline\n' }])
  })

  it('a line stream that fails exits the code the file gives that failure', () => {
    expect(process.state().exitCodes).toStrictEqual([4])
  })
})

describe('a stream that ends well', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ exitCodes: [] })
    await createCliRunner({ ports: { terminal, process, files } }).runCli({ ...INPUT, argv: ['calls', 'export'] }, FEED_DATA, () => ({
      ok: true,
      value: FEED,
    }))
  })

  it('a json stream writes each item as one line of JSON', () => {
    expect(terminal.state().output).toMatchObject([{ text: '"+15550100"\n' }, { text: '"+15550101"\n' }])
  })

  it('a json stream that ends well exits 0', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

const SESSION_DATA = {
  name: 'chat',
  description: 'Talks.',
  commands: {
    ping: {
      '': {
        description: 'Starts a session.',
        input: {
          ok: { constant: { value: true as const } },
          value: {
            since: { 'optional-string': { flag: '--since', description: 'First day.' } },
            until: { 'optional-string': { flag: '--until', description: 'Last day.' } },
          },
        },
      },
    },
  },
}

describe('a CLI file with a command that has no words', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ exitCodes: [] })
    await createCliRunner({ ports: { terminal, process, files } }).runCli({ ...INPUT, argv: ['--since', 'monday'] }, SESSION_DATA, () => ({
      ok: true,
      value: PING,
    }))
  })

  it('a command whose key is empty runs when no word is given', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"since":{"kind":"given","value":"monday"},"until":{"kind":"absent"}}\n' }])
  })

  it('exits 0', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})
