import type { Duration } from '@ai-swfactory-oss/clock'
import { createMemoryClock } from '@ai-swfactory-oss/clock/memory'
import { createMemoryFiles } from '@ai-swfactory-oss/files/memory'
import type { AttachedEnding, OwnProcessState } from '@ai-swfactory-oss/process'
import { createMemoryOwnProcess, type MemoryOwnProcess } from '@ai-swfactory-oss/process/memory'
import type { TerminalState } from '@ai-swfactory-oss/terminal'
import { createMemoryTerminal, type MemoryTerminal } from '@ai-swfactory-oss/terminal/memory'
import { assert, beforeAll, describe, expect, it } from 'vitest'

import type { CommandFailure } from './ending'
import type { DataValue } from './json-tree'
import type { GivenOrAbsent } from './presence'
import { createCliRunner } from './run-cli'

const INSTALLED = createMemoryFiles({ entries: [] })
assert(INSTALLED.kind === 'files', 'the initial tree is refused')
const { files } = INSTALLED

const RUNNING: OwnProcessState = {
  exitCodes: [],
  endCodes: [],
  endSignals: [],
  endFailed: { kind: 'end-failed', message: 'the process still runs' },
  interrupts: [],
}

const clock = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

const OPEN: TerminalState = { input: '', output: [], closed: [], writes: { kind: 'immediate' } }

const INPUT = {
  env: { CALLS_ACCOUNT: 'acme' },
  stdinIsTerminal: true,
  stdoutIsTerminal: true,
  versionFrom: { packageName: 'calls', fromPath: 'calls/dist/cli.js' },
}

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

const ITEMS = {
  name: 'tool',
  description: 'Reads items.',
  jsonSwitch: { flag: '--json', description: 'Print JSON.' },
  groups: { item: 'Reads one item.', items: 'Reads items.' },
  commands: {
    view: {
      'item view': {
        description: 'Prints one item.',
        input: {
          ok: { constant: { value: true as const } },
          value: {
            id: { string: { position: 1, description: 'The item.' } },
            fields: { string: { flag: '--json', description: 'Which fields.', default: 'all' } },
          },
        },
        output: { text: { line: [{ field: { id: {} } }, { text: ' with ' }, { field: { fields: {} } }] } },
      },
    },
    list: {
      'items list': {
        description: 'Lists items.',
        input: { ok: { constant: { value: true as const } }, value: { day: { string: { flag: '--day', description: 'The day.' } } } },
        output: { text: { line: [{ field: { day: {} } }] } },
      },
    },
  },
}

interface Answer<T> {
  readonly ok: true
  readonly value: T
}

interface Tool {
  readonly view: (
    answer: Answer<{ readonly id: string; readonly fields: string }>,
  ) => Answer<{ readonly id: string; readonly fields: string }>
  readonly list: (answer: Answer<{ readonly day: string }>) => Answer<{ readonly day: string }>
}

const TOOL: Tool = { view: structuredClone, list: structuredClone }

let terminal: MemoryTerminal
let process: MemoryOwnProcess

describe('a command of a CLI file', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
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
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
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

interface Printer {
  readonly print: (answer: Answer<{ readonly lines: readonly string[] }>) => Answer<{ readonly lines: readonly string[] }>
}

const PRINTER: Printer = { print: structuredClone }

describe('a command of a CLI file whose result holds its lines', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['print', '--line', '2 items', '--line', 'a', '--line', 'b'] },
      {
        name: 'printer',
        description: 'Prints lines.',
        commands: {
          print: {
            print: {
              description: 'Prints its lines.',
              input: {
                ok: { constant: { value: true as const } },
                value: { lines: { strings: { flag: '--line', description: 'A line.' } } },
              },
              output: { text: { each: { lines: {} } } },
            },
          },
        },
      },
      () => ({ ok: true, value: PRINTER }),
    )
  })

  it('a text form with no line prints each text of the list', () => {
    expect(terminal.state().output).toMatchObject([{ text: '2 items\na\nb\n' }])
  })
})

interface Verifier {
  readonly parse: (text: string) => Answer<string>
  readonly verify: (
    answer: Answer<{ readonly ok: boolean; readonly file: string }>,
  ) => Answer<{ readonly ok: boolean; readonly file: string }>
}

const VERIFIER: Verifier = { verify: structuredClone, parse: JSON.parse }

const CHECKS = {
  name: 'tool',
  description: 'Checks files.',
  commands: {
    parse: {
      parse: {
        description: 'Parses a text.',
        input: { '0': { string: { position: 1, name: 'text', description: 'The text.' } } },
        usageExit: 2,
        defectExit: 0,
      },
    },
    verify: {
      verify: {
        description: 'Checks one file.',
        input: {
          ok: { constant: { value: true as const } },
          value: {
            file: { string: { position: 1, description: 'The file.' } },
            ok: { switch: { flag: '--ok', description: 'Whether the file is good.' } },
          },
        },
        resultExits: { ok: { false: { code: 3, description: 'There are findings.' } } },
      },
    },
  },
}

const VERIFY_HELP = `Usage: tool verify [options] <file>

Checks one file.

Arguments:
  file  The file.

Options:
  [--ok]  Whether the file is good.

Global options:
  -h, --help  Print this help.
  --version   Print the version.
  --opencli   Print the OpenCLI document.

Exit codes:
  0    success
  1    failed
  3    There are findings.
  64   usage
  130  interrupted
  141  broken-pipe
  143  terminated
`

describe('a command of a CLI file whose result has a listed value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['verify', 'a.txt'] }, CHECKS, () => ({
      ok: true,
      value: VERIFIER,
    }))
  })

  it('a result whose field holds a listed value is written to stdout', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"file":"a.txt","ok":false}\n' }])
  })

  it('a result whose field holds a listed value exits its code', () => {
    expect(process.state().exitCodes).toStrictEqual([3])
  })
})

describe('a command of a CLI file whose result has another value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['verify', 'a.txt', '--ok'] },
      CHECKS,
      () => ({
        ok: true,
        value: VERIFIER,
      }),
    )
  })

  it('a result whose field holds another value exits 0', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

describe('the help of a command of a CLI file with result codes', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['verify', '--help'] }, CHECKS, () => ({
      ok: true,
      value: VERIFIER,
    }))
  })

  it('the help of a command lists the codes of its result with their descriptions', () => {
    expect(terminal.state().output).toMatchObject([{ text: VERIFY_HELP }])
  })
})

describe('an unknown option of a command with its own usage code', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['parse', '{}', '--all'] },
      CHECKS,
      () => ({
        ok: true,
        value: VERIFIER,
      }),
    )
  })

  it('an unknown option of a command with its own usage code exits that code', () => {
    expect(process.state().exitCodes).toStrictEqual([2])
  })
})

describe('a config that is refused for a command with its own usage code', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['parse', '{}'] }, CHECKS, () => ({
      ok: false,
      error: { kind: 'closed', message: 'the tool is closed' },
    }))
  })

  it('a config the sdk refuses exits the usage code of the command', () => {
    expect(process.state().exitCodes).toStrictEqual([2])
  })
})

describe('an operation that throws for a command with its own defect code', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['parse', '{'] }, CHECKS, () => ({
      ok: true,
      value: VERIFIER,
    }))
  })

  it('an operation that rejects exits the defect code of its command', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

describe('an argv that matches no command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['delete'] }, CHECKS, () => ({
      ok: true,
      value: VERIFIER,
    }))
  })

  it('an argv that matches no command exits 64 when the commands have another usage code', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

const WORDLESS = {
  name: 'tool',
  description: 'Parses texts.',
  commands: {
    parse: {
      '': {
        description: 'Parses a text.',
        input: { '0': { string: { flag: '--text', name: 'text', description: 'The text.' } } },
        usageExit: 2,
      },
    },
  },
}

describe('a word after the options of a command with no words', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--text', '{}', 'delete'] },
      WORDLESS,
      () => ({
        ok: true,
        value: VERIFIER,
      }),
    )
  })

  it('a word that matches no command after the options of a command with no words exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an unknown option of a command with no words', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['--all'] }, WORDLESS, () => ({
      ok: true,
      value: VERIFIER,
    }))
  })

  it('an unknown option of a command with no words exits its usage code', () => {
    expect(process.state().exitCodes).toStrictEqual([2])
  })
})

describe('an option of a command with no words before another command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--text', '{}', 'verify', 'a.ts', '--ok'] },
      { ...WORDLESS, commands: { ...WORDLESS.commands, verify: CHECKS.commands.verify } },
      () => ({ ok: true, value: VERIFIER }),
    )
  })

  it('an option of a command with no words before another command and its option exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a json switch with a value before a command with its own usage code', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--json=1', 'parse', '{}'] },
      { ...CHECKS, jsonSwitch: { flag: '--json', description: 'Print JSON.' } },
      () => ({ ok: true, value: VERIFIER }),
    )
  })

  it('a json switch with a value exits the usage code of the command', () => {
    expect(process.state().exitCodes).toStrictEqual([2])
  })
})

describe('an operation that takes two arguments and fails', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['calls', 'get', 'call-9'] },
      DATA,
      () => ({
        ok: true,
        value: ECHO,
      }),
    )
  })

  it('prints the message of the failure', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'call-9\n' }])
  })

  it('exits the code the file gives that failure', () => {
    expect(process.state().exitCodes).toStrictEqual([3])
  })
})

describe('an unknown command with the json switch of the file', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['calls', 'drop', '--json'] },
      { ...DATA, jsonSwitch: { flag: '--json', description: 'Print JSON.' } },
      () => ({ ok: true, value: ECHO }),
    )
  })

  it('with the json switch of the file an unknown command is JSON on stderr', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '{"error":{"kind":"unknown-command","message":"no command matches \'calls drop\'"}}\n' },
    ])
  })
})

describe('an operation that fails with the json switch of the file', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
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

describe('a command with its own flag spelled like the json switch', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['item', 'view', '7', '--json', 'id,title'] },
      ITEMS,
      () => ({
        ok: true,
        value: TOOL,
      }),
    )
  })

  it('after the command words the flag is the one of the command', () => {
    expect(terminal.state().output).toMatchObject([{ text: '7 with id,title\n' }])
  })
})

describe('the json switch before a command with its own flag of that spelling', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--json', 'item', 'view', '7', '--json', 'id,title'] },
      ITEMS,
      () => ({
        ok: true,
        value: TOOL,
      }),
    )
  })

  it('before the command words the flag is the json switch', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"id":"7","fields":"id,title"}\n' }])
  })
})

describe('the json switch after a command with no flag of that spelling', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['items', 'list', '--day', 'monday', '--json'] },
      ITEMS,
      () => ({
        ok: true,
        value: TOOL,
      }),
    )
  })

  it('the json switch works after the command words', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"day":"monday"}\n' }])
  })
})

describe('an SDK that refuses its config', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['calls', 'list'] },
      DATA,
      ({ auth }) => ({
        ok: false,
        error: { kind: 'closed', message: auth.account },
      }),
    )
  })

  it('was given the config the globals fill', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'acme\n' }])
  })
})

describe('a file that is not valid', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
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

  it('an invalid file ends the process with 1', () => {
    expect(process.state().endCodes).toStrictEqual([1])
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
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['calls', 'follow'] },
      FEED_DATA,
      () => ({
        ok: true,
        value: FEED,
      }),
    )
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
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['calls', 'export'] },
      FEED_DATA,
      () => ({
        ok: true,
        value: FEED,
      }),
    )
  })

  it('a json stream writes each item as one line of JSON', () => {
    expect(terminal.state().output).toMatchObject([{ text: '"+15550100"\n' }, { text: '"+15550101"\n' }])
  })

  it('a json stream that ends well exits 0', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

describe('an option that is left out and has two variables', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, env: { CALLS_DAY: '', DAY: 'monday' }, argv: ['ping'] },
      {
        name: 'calls',
        description: 'Reads phone calls.',
        commands: {
          ping: {
            ping: {
              description: 'Answers.',
              input: {
                ok: { constant: { value: true as const } },
                value: {
                  since: { 'optional-string': { flag: '--since', env: ['CALLS_DAY', 'DAY'], description: 'First day.' } },
                  until: { 'optional-string': { flag: '--until', description: 'Last day.' } },
                },
              },
            },
          },
        },
      },
      () => ({ ok: true, value: PING }),
    )
  })

  it('reaches the operation with the value of the variable that is set', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"since":{"kind":"given","value":"monday"},"until":{"kind":"absent"}}\n' }])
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
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--since', 'monday'] },
      SESSION_DATA,
      () => ({
        ok: true,
        value: PING,
      }),
    )
  })

  it('a command whose key is empty runs when no word is given', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"since":{"kind":"given","value":"monday"},"until":{"kind":"absent"}}\n' }])
  })

  it('exits 0', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

describe('a command that has no words and the json switch', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--json', '--since', 'monday', '--json'] },
      { ...SESSION_DATA, jsonSwitch: { flag: '--json', description: 'Print JSON.' } },
      () => ({ ok: true, value: PING }),
    )
  })

  it('a command whose key is empty takes the json switch before and after its own options', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"since":{"kind":"given","value":"monday"},"until":{"kind":"absent"}}\n' }])
  })

  it('exits 0', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

const EDITOR = {
  name: 'notes',
  description: 'Edits notes.',
  commands: {
    call: {
      edit: {
        description: 'Edits one day.',
        input: { ok: { constant: { value: true as const } }, value: { day: { string: { position: 1, description: 'Which day.' } } } },
        terminal: { required: {} },
      },
    },
  },
}

const EDIT_HELP = `Usage: notes edit [options] <day>

Edits one day. Needs a terminal.

Arguments:
  day  Which day.

Global options:
  -h, --help  Print this help.
  --version   Print the version.
  --opencli   Print the OpenCLI document.

Exit codes:
  0    success
  1    failed
  64   usage
  130  interrupted
  141  broken-pipe
  143  terminated
`

describe('a command that requires a terminal, with stdin that is not one', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['edit', 'monday'], stdinIsTerminal: false },
      EDITOR,
      () => ({ ok: false, error: { kind: 'closed', message: 'the sdk was created' } }),
    )
  })

  it('a command that requires a terminal is refused naming the command when stdin is not one', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the command 'edit' needs a terminal: stdin and stdout must both be one\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a command that requires a terminal, with stdout that is not one', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['edit', 'monday'], stdoutIsTerminal: false },
      EDITOR,
      () => ({ ok: false, error: { kind: 'closed', message: 'the sdk was created' } }),
    )
  })

  it('a command that requires a terminal is refused when stdout is not one', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the command 'edit' needs a terminal: stdin and stdout must both be one\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a command that requires a terminal, with stdin that is not known', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['edit', 'monday'], stdinIsTerminal: undefined },
      EDITOR,
      () => ({ ok: false, error: { kind: 'closed', message: 'the sdk was created' } }),
    )
  })

  it('a command that requires a terminal is refused when it is not known whether stdin is one', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the command 'edit' needs a terminal: stdin and stdout must both be one\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a command that requires a terminal, with both terminals', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['edit', 'monday'] }, EDITOR, () => ({
      ok: true,
      value: CALL,
    }))
  })

  it('a command that requires a terminal runs when stdin and stdout are terminals', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"day":"monday"}\n' }])
  })

  it('exits 0', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

describe('a command that requires a terminal and lacks an argument, with no terminal', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['edit'], stdinIsTerminal: false },
      EDITOR,
      () => ({ ok: false, error: { kind: 'closed', message: 'the sdk was created' } }),
    )
  })

  it('a command that requires a terminal says first what is wrong with its input', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the argument <day> is missing\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a command that requires a terminal, with the json switch and no terminal', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['edit', 'monday', '--json'], stdinIsTerminal: false },
      { ...EDITOR, jsonSwitch: { flag: '--json', description: 'Print JSON.' } },
      () => ({ ok: false, error: { kind: 'closed', message: 'the sdk was created' } }),
    )
  })

  it('with the json switch the refusal of a command that requires a terminal is json', () => {
    expect(terminal.state().output).toMatchObject([
      {
        text: '{"error":{"kind":"missing-terminal","message":"the command \'edit\' needs a terminal: stdin and stdout must both be one"}}\n',
      },
    ])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('the help of a command that requires a terminal', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['edit', '--help'], stdinIsTerminal: false, stdoutIsTerminal: false },
      EDITOR,
      () => ({ ok: false, error: { kind: 'closed', message: 'the sdk was created' } }),
    )
  })

  it('the help of a command that requires a terminal is printed without one and says so', () => {
    expect(terminal.state().output).toMatchObject([{ text: EDIT_HELP }])
  })

  it('exits 0', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

describe('a command with no words that requires a terminal, with no terminal', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--since', 'monday'], stdoutIsTerminal: false },
      {
        ...SESSION_DATA,
        commands: { ping: { '': { ...SESSION_DATA.commands.ping[''], terminal: { required: {} } } } },
      },
      () => ({ ok: false, error: { kind: 'closed', message: 'the sdk was created' } }),
    )
  })

  it('a command with no words that requires a terminal is refused without one', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'this command needs a terminal: stdin and stdout must both be one\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a command that does not require a terminal, with no terminal', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--since', 'monday'], stdinIsTerminal: false, stdoutIsTerminal: false },
      SESSION_DATA,
      () => ({ ok: true, value: PING }),
    )
  })

  it('a command that does not require a terminal runs without one', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"since":{"kind":"given","value":"monday"},"until":{"kind":"absent"}}\n' }])
  })

  it('exits 0', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

type PathOrContent = { readonly kind: 'path'; readonly path: string } | { readonly kind: 'content'; readonly text: string }

interface Merged {
  readonly base: GivenOrAbsent<PathOrContent>
  readonly sources: readonly PathOrContent[]
}

interface Merger {
  readonly merge: (answer: Answer<Merged>) => Answer<Merged>
  readonly read: (answer: Answer<{ readonly file: PathOrContent }>) => Answer<{ readonly file: PathOrContent }>
  readonly note: (answer: Answer<{ readonly text: string }>) => Answer<{ readonly text: string }>
  readonly store: (answer: Answer<{ readonly value: DataValue }>) => Answer<{ readonly value: DataValue }>
}

const MERGER: Merger = { merge: structuredClone, read: structuredClone, note: structuredClone, store: structuredClone }

const MERGE_DATA = {
  name: 'merger',
  description: 'Merges files.',
  jsonSwitch: { flag: '--json', description: 'Print JSON.' },
  commands: {
    merge: {
      merge: {
        description: 'Merges files.',
        input: {
          ok: { constant: { value: true as const } },
          value: {
            base: { 'optional-string': { flag: '--base', aliases: ['-b'], stdin: {}, description: 'The first file.' } },
            sources: { strings: { flag: '--input', stdin: {}, description: 'A file to merge.' } },
          },
        },
        usageExit: 2,
      },
    },
    read: {
      read: {
        description: 'Reads a file.',
        input: {
          ok: { constant: { value: true as const } },
          value: { file: { string: { position: 1, stdin: {}, description: 'The file.' } } },
        },
      },
    },
    note: {
      note: {
        description: 'Stores a note.',
        input: { ok: { constant: { value: true as const } }, value: { text: { 'stdin-text': { description: 'The note.' } } } },
      },
    },
    store: {
      store: {
        description: 'Stores a value.',
        input: { ok: { constant: { value: true as const } }, value: { value: { 'stdin-json': { description: 'The value to store.' } } } },
        usageExit: 2,
      },
    },
  },
}

const READ_HELP = `Usage: merger [global options] read [options] <file>

Reads a file.

Arguments:
  file  The file. Use - to read stdin.

Global options:
  [--json]    Print JSON.
  -h, --help  Print this help.
  --version   Print the version.
  --opencli   Print the OpenCLI document.

Exit codes:
  0    success
  1    failed
  64   usage
  130  interrupted
  141  broken-pipe
  143  terminated
`

describe('an option that is given a dash', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'a\nb\n' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['merge', '-b', '-'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('an option passes a dash as the content of stdin', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '{"base":{"kind":"given","value":{"kind":"content","text":"a\\nb\\n"}},"sources":[]}\n' },
    ])
  })
})

describe('an option that is given a dash after an equals sign', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'a' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['merge', '--base=-'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('a dash after an equals sign is the content of stdin', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '{"base":{"kind":"given","value":{"kind":"content","text":"a"}},"sources":[]}\n' },
    ])
  })
})

describe('an option that can read stdin and is given a path', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'left' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['merge', '--base', 'a.json'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('an option that can read stdin passes another word as a path', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '{"base":{"kind":"given","value":{"kind":"path","path":"a.json"}},"sources":[]}\n' },
    ])
  })

  it('an input that can read stdin leaves it unread when it is given a path', () => {
    expect(terminal.state().input).toBe('left')
  })
})

describe('a positional that is given a dash', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'a' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['read', '-', '--json'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('a positional passes a dash as the content of stdin', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"file":{"kind":"content","text":"a"}}\n' }])
  })
})

describe('a positional that is given a dash after a double dash', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'a' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['read', '--', '-'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('a dash after a double dash is the content of stdin', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"file":{"kind":"content","text":"a"}}\n' }])
  })
})

describe('a repeated option that is given a dash between two paths', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'x' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['merge', '--input', 'a.json', '--input', '-', '--input', 'b.json'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('a repeated option passes the content of stdin in the place of its dash', () => {
    expect(terminal.state().output).toMatchObject([
      {
        text: '{"base":{"kind":"absent"},"sources":[{"kind":"path","path":"a.json"},{"kind":"content","text":"x"},{"kind":"path","path":"b.json"}]}\n',
      },
    ])
  })
})

describe('a dash with an empty stdin', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: '' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['read', '-'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('empty stdin is passed as the empty text', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"file":{"kind":"content","text":""}}\n' }])
  })
})

describe('a repeated option that is given two dashes', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'left' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['merge', '--input', '-', '--input', '-'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('a second dash of a repeated option is refused naming the flag', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the option --input reads stdin a second time\n' }])
  })

  it('a second dash exits the usage code of the command', () => {
    expect(process.state().exitCodes).toStrictEqual([2])
  })

  it('a second dash leaves stdin unread', () => {
    expect(terminal.state().input).toBe('left')
  })
})

describe('two options that are given a dash', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'left' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['merge', '--input', '-', '-b', '-'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('a second dash of another input is refused naming the later one', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the option --base reads stdin a second time\n' }])
  })
})

describe('an unknown option beside a dash', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'left' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['read', '-', '--all'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('an unknown option beside a dash leaves stdin unread', () => {
    expect(terminal.state().input).toBe('left')
  })
})

describe('a dash in front of an SDK that refuses its config', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'left' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['read', '-'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: false, error: { kind: 'closed', message: 'the sdk is closed' } }),
    )
  })

  it('a config that is refused leaves stdin unread', () => {
    expect(terminal.state().input).toBe('left')
  })
})

describe('a command that is given the whole of stdin', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'a\n' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['note'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('an input that is the whole of stdin passes its text', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"text":"a\\n"}\n' }])
  })
})

describe('a command that is given the JSON of stdin', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: '{"theme":["dark",1,null]}\n' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['store'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('an input that is the JSON of stdin passes the parsed value', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"value":{"theme":["dark",1,null]}}\n' }])
  })
})

describe('a command that is given the JSON of a stdin that is not JSON', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'secret' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['store'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('stdin that is not JSON is refused without printing it', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'stdin is not valid JSON\n' }])
  })

  it('stdin that is not JSON exits the usage code of the command', () => {
    expect(process.state().exitCodes).toStrictEqual([2])
  })
})

describe('a command that is given the JSON of an empty stdin', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: '' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['store'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('empty stdin is not JSON', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'stdin is not valid JSON\n' }])
  })
})

describe('a command that is given the JSON of a stdin that is not JSON, with the json switch', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'secret' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['store', '--json'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('with the json switch stdin that is not JSON is JSON on stderr', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"error":{"kind":"stdin-not-json","message":"stdin is not valid JSON"}}\n' }])
  })
})

describe('the help of a command with an input that can read stdin', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: 'left' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['read', '--help'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('the help of an input that can read stdin says so', () => {
    expect(terminal.state().output).toMatchObject([{ text: READ_HELP }])
  })

  it('the help leaves stdin unread', () => {
    expect(terminal.state().input).toBe('left')
  })
})

const DEEP = `${'[{"a":{"b":'.repeat(1500)}1${'}}]'.repeat(1500)}`

const DEEP_ANSWER = `{"ok":true,"value":{"ok":false,"name":"left","tree":${DEEP}}}`

interface Reader {
  readonly check: (text: string) => Answer<{ readonly ok: boolean }>
  readonly show: (text: string) => Answer<{ readonly name: string }>
}

const READER: Reader = { check: JSON.parse, show: JSON.parse }

const READER_DATA = {
  name: 'reader',
  description: 'Reads trees.',
  commands: {
    check: {
      check: {
        description: 'Checks a tree.',
        input: { '0': { string: { position: 1, name: 'text', description: 'The tree.' } } },
        resultExits: { ok: { false: { code: 7, description: 'There are findings.' } } },
      },
    },
    show: {
      show: {
        description: 'Prints the name of a tree.',
        input: { '0': { string: { position: 1, name: 'text', description: 'The tree.' } } },
        output: { text: { line: [{ field: { name: {} } }] } },
      },
    },
  },
}

describe('a command that is given a __proto__ key in the JSON of stdin', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: '{"__proto__":{"x":1},"a":[{"__proto__":2}]}' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['store'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('a __proto__ key in the JSON of stdin is passed as a key of the value', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"value":{"__proto__":{"x":1},"a":[{"__proto__":2}]}}\n' }])
  })
})

describe('a command that is given a list as a __proto__ key in the JSON of stdin', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: '{"__proto__":["a"],"b":2}' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['store'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('a __proto__ key in the JSON of stdin gives the value no other fields', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"value":{"__proto__":["a"],"b":2}}\n' }])
  })
})

describe('a command that is given deep JSON', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: DEEP })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['store'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: { ...MERGER, store: Object } }),
    )
  })

  it('the JSON of stdin with 1500 lists inside each other is passed', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

describe('a command that is given a number that is too large in the JSON of stdin', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: '[1e999]' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['store'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('a number in the JSON of stdin that is too large is passed as infinity', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"value":[null]}\n' }])
  })
})

describe('a command that is given JSON after a byte order mark', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: '\uFEFF{"a":1}' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['store'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('the JSON of stdin is read without its byte order mark', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"value":{"a":1}}\n' }])
  })
})

describe('a command that is given the JSON of a byte order mark alone', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: '\uFEFF' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['store'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('stdin that holds only a byte order mark is not JSON', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'stdin is not valid JSON\n' }])
  })
})

describe('a command that is given a text after a byte order mark', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: '\uFEFFa' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['note'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('the text of stdin keeps its byte order mark', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"text":"\uFEFFa"}\n' }])
  })
})

describe('a dash for a stdin that starts with a byte order mark', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, input: '\uFEFFa' })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['read', '-'], stdinIsTerminal: false },
      MERGE_DATA,
      () => ({ ok: true, value: MERGER }),
    )
  })

  it('the content of a dash keeps its byte order mark', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"file":{"kind":"content","text":"\uFEFFa"}}\n' }])
  })
})

describe('a deep result whose field holds a listed value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['check', DEEP_ANSWER], stdinIsTerminal: false },
      READER_DATA,
      () => ({ ok: true, value: READER }),
    )
  })

  it('a result with 1500 lists inside each other exits the code of its field', () => {
    expect(process.state().exitCodes).toStrictEqual([7])
  })
})

describe('a deep result that is printed in a text form', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['show', DEEP_ANSWER], stdinIsTerminal: false },
      READER_DATA,
      () => ({ ok: true, value: READER }),
    )
  })

  it('a text form prints a field of a result with 1500 lists inside each other', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'left\n' }])
  })
})

type Page = { readonly ok: true; readonly value: string } | { readonly ok: false; readonly error: CommandFailure }

interface Desk {
  readonly show: (page: Page) => Page
  readonly check: (answer: Answer<{ readonly done: boolean }>) => Answer<{ readonly done: boolean }>
  readonly parse: (text: string) => Page
  readonly follow: (pages: readonly Page[]) => AsyncIterable<Page>
  readonly session: { readonly end: () => Page | Promise<Page> }
}

const BUSY = '{"ok":false,"error":{"kind":"busy","message":"the session is busy"}}'

const DESK: Desk = {
  show: structuredClone,
  check: structuredClone,
  parse: JSON.parse,
  follow: ReadableStream.from.bind(ReadableStream),
  session: { end: JSON.parse.bind(JSON, BUSY) },
}

const BROKEN_DESK: Desk = {
  ...DESK,
  session: { end: Reflect.apply.bind(Reflect, Promise.reject.bind(Promise, 'a secret detail'), undefined, []) },
}

const durationOf: (text: string) => Duration = JSON.parse

const time = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

const SLOW_DESK: Desk = { ...DESK, session: { end: Reflect.apply.bind(Reflect, time.wait, undefined, [durationOf('5000')]) } }

const CALM_DESK: Desk = { ...DESK, session: { end: JSON.parse.bind(JSON, '{"ok":true,"value":"closed"}') } }

const DESK_DATA = {
  name: 'desk',
  description: 'Shows pages.',
  jsonSwitch: { flag: '--json', description: 'Print JSON.' },
  close: { session: { end: {} } },
  commands: {
    show: {
      show: { description: 'Shows a page.', input: { '0': { constant: { value: { ok: true, value: 'kept' } } } }, defectExit: 5 },
      lose: {
        description: 'Shows a page that is lost.',
        input: { '0': { constant: { value: { ok: false, error: { kind: 'lost', message: 'the page is lost' } } } } },
        exits: { lost: 0 },
      },
    },
    check: {
      check: {
        description: 'Checks the pages.',
        input: { '0': { constant: { value: { ok: true, value: { done: false } } } } },
        resultExits: { done: { false: { code: 3, description: 'There is work left.' } } },
      },
    },
    parse: { crash: { description: 'Stops on an unexpected error.', input: { '0': { constant: { value: '{' } } } } },
    follow: {
      follow: {
        description: 'Prints each page.',
        input: {
          '0': {
            constant: {
              value: [
                { ok: true, value: 'one' },
                { ok: true, value: 'two' },
              ],
            },
          },
        },
        output: { 'line-stream': {} },
      },
    },
  },
} as const

describe('a close that fails after a command that succeeds', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['show'] }, DESK_DATA, () => ({
      ok: true,
      value: DESK,
    }))
  })

  it('the sdk is closed once after a command that succeeds', () => {
    expect(terminal.state().output).toMatchObject([{ text: '"kept"\n' }, { text: 'the session is busy\n' }])
  })

  it('a close that fails after a result exits the defect code of the command', () => {
    expect(process.state().exitCodes).toStrictEqual([5])
  })
})

describe('a close that fails while stderr is closed', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, closed: ['stderr'] })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['show'] }, DESK_DATA, () => ({
      ok: true,
      value: DESK,
    }))
  })

  it('a close that fails leaves the result on stdout and writes its message to stderr', () => {
    expect(terminal.state().output).toMatchObject([{ text: '"kept"\n' }])
  })
})

describe('a close that fails after a command that fails', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['lose'] }, DESK_DATA, () => ({
      ok: true,
      value: DESK,
    }))
  })

  it('the sdk is closed once after a command that fails', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '{"error":{"kind":"lost","message":"the page is lost"}}\n' },
      { text: 'the session is busy\n' },
    ])
  })

  it('a close that fails after a failed command keeps the exit code of the command', () => {
    expect(process.state().exitCodes).toStrictEqual([0])
  })
})

describe('a close that fails after an operation that rejects', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['crash'] }, DESK_DATA, () => ({
      ok: true,
      value: DESK,
    }))
  })

  it('the sdk is closed once after an operation that rejects', () => {
    expect(terminal.state().output).toMatchObject([
      { text: 'the command stopped on an unexpected error\n' },
      { text: 'the session is busy\n' },
    ])
  })
})

describe('a close that fails after a result with its own code', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['check'] }, DESK_DATA, () => ({
      ok: true,
      value: DESK,
    }))
  })

  it('a close that fails after a result with its own code keeps that code', () => {
    expect(process.state().exitCodes).toStrictEqual([3])
  })
})

describe('a close that fails after a stream', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['follow'] }, DESK_DATA, () => ({
      ok: true,
      value: DESK,
    }))
  })

  it('the sdk is closed once after the last item of a stream is written', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'one\n' }, { text: 'two\n' }, { text: 'the session is busy\n' }])
  })
})

describe('a close that fails after a stream that lost its reader', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, closed: ['stdout'] })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['follow'] }, DESK_DATA, () => ({
      ok: true,
      value: DESK,
    }))
  })

  it('the sdk is closed when stdout is closed during a stream', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the session is busy\n' }])
  })

  it('a stream that lost its reader keeps its code when the close fails', () => {
    expect(process.state().exitCodes).toStrictEqual([141])
  })
})

describe('a usage error of a CLI that closes its sdk', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['show', '--all'] }, DESK_DATA, () => ({
      ok: true,
      value: DESK,
    }))
  })

  it('a usage error closes no sdk', () => {
    expect(terminal.state().output).toHaveLength(1)
  })
})

describe('a close that fails with the json switch', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['show', '--json'] }, DESK_DATA, () => ({
      ok: true,
      value: DESK,
    }))
  })

  it('with the json switch a close that fails is JSON on stderr', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '"kept"\n' },
      { text: '{"error":{"kind":"busy","message":"the session is busy"}}\n' },
    ])
  })
})

describe('a close that rejects', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['show'] }, DESK_DATA, () => ({
      ok: true,
      value: BROKEN_DESK,
    }))
  })

  it('a close that rejects counts as failed', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '"kept"\n' },
      { text: 'the sdk stopped on an unexpected error while it closed\n' },
    ])
  })
})

describe('a close that never ends', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli({ ...INPUT, argv: ['show'] }, DESK_DATA, () => ({
      ok: true,
      value: SLOW_DESK,
    }))
  })

  it('a close that never ends is given up after 5 seconds and counts as failed', () => {
    expect(terminal.state().output).toMatchObject([{ text: '"kept"\n' }, { text: 'the sdk did not close within 5 seconds\n' }])
  })
})

describe('a close that ends well', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['show'] }, DESK_DATA, () => ({
      ok: true,
      value: CALM_DESK,
    }))
  })

  it('a command ends the process with its exit code', () => {
    expect(process.state().endCodes).toStrictEqual([0])
  })

  it('a close that ends well writes nothing', () => {
    expect(terminal.state().output).toMatchObject([{ text: '"kept"\n' }])
  })
})

describe('the help of a CLI that closes its sdk', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['--help'] }, DESK_DATA, () => ({
      ok: true,
      value: DESK,
    }))
  })

  it('the help ends the process with 0', () => {
    expect(process.state().endCodes).toStrictEqual([0])
  })
})

const DESK_FILES = createMemoryFiles({
  entries: [{ path: 'desk/package.json', kind: 'file', content: btoa('{"name":"desk","version":"1.2.3"}'), executable: false, links: 1 }],
})
assert(DESK_FILES.kind === 'files', 'the tree of the desk is refused')
const { files: deskFiles } = DESK_FILES

describe('the opencli document of a CLI that closes its sdk', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files: deskFiles, clock } }).runCli(
      { ...INPUT, argv: ['--opencli'], versionFrom: { packageName: 'desk', fromPath: 'desk/dist/cli.js' } },
      DESK_DATA,
      () => ({ ok: true, value: DESK }),
    )
  })

  it('the opencli document ends the process with 0', () => {
    expect(process.state().endCodes).toStrictEqual([0])
  })
})

const counted = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

const COUNTED_DESK: Desk = { ...DESK, session: { end: Reflect.apply.bind(Reflect, counted.wait, undefined, [durationOf('1000')]) } }

const patient = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

const PATIENT_DESK: Desk = { ...DESK, session: { end: Reflect.apply.bind(Reflect, patient.wait, undefined, [durationOf('4999')]) } }

describe('a close that takes one second of the clock', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: counted } }).runCli({ ...INPUT, argv: ['show'] }, DESK_DATA, () => ({
      ok: true,
      value: COUNTED_DESK,
    }))
  })

  it('a close is called only once', () => {
    expect(counted.state()).toStrictEqual({ now: 1004, monotonic: 1004, pending: [] })
  })

  it('a close that ends in time leaves no wait open', () => {
    expect(counted.state().pending).toStrictEqual([])
  })
})

describe('a close that answers just before the limit', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: patient } }).runCli({ ...INPUT, argv: ['show'] }, DESK_DATA, () => ({
      ok: true,
      value: PATIENT_DESK,
    }))
  })

  it('a close that answers after 4999 milliseconds is not given up', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '"kept"\n' },
      { text: 'the sdk stopped on an unexpected error while it closed\n' },
    ])
  })
})

describe('a close that reports progress', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['show'] },
      DESK_DATA,
      (_config, report) => ({
        ok: true,
        value: { ...DESK, session: { end: Reflect.apply.bind(Reflect, report, undefined, ['closing']) } },
      }),
    )
  })

  it('the result is written before the sdk is closed', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '"kept"\n' },
      { text: 'closing\n' },
      { text: 'the sdk stopped on an unexpected error while it closed\n' },
    ])
  })
})

describe('a config that is refused by a CLI that closes its sdk', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['show'] }, DESK_DATA, () => ({
      ok: false,
      error: { kind: 'refused', message: 'the desk is not open' },
    }))
  })

  it('a create that refuses its config closes no sdk', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the desk is not open\n' }])
  })
})

interface Scale {
  readonly weigh: () => { readonly ok: true; readonly value: { readonly done: boolean; readonly size: bigint } }
}

const SCALE: Scale = { weigh: Object.bind(undefined, { ok: true, value: { done: false, size: 1n } }) }

const SCALE_DATA = {
  name: 'scale',
  description: 'Weighs.',
  commands: {
    weigh: {
      weigh: {
        description: 'Weighs.',
        output: { 'exit-code': {} },
        resultExits: { done: { false: { code: 3, description: 'There is work left.' } } },
        defectExit: 5,
      },
    },
  },
} as const

describe('a result with its own codes that cannot be written as JSON', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['weigh'] }, SCALE_DATA, () => ({
      ok: true,
      value: SCALE,
    }))
  })

  it('a result whose codes cannot be read exits the defect code', () => {
    expect(process.state().exitCodes).toStrictEqual([5])
  })
})

interface Mill {
  readonly grind: () => Page | Promise<Page>
  readonly pour: () => AsyncIterable<Page>
  readonly keep: (text: string) => Page | Promise<Page>
  readonly session: { readonly end: () => Page | Promise<Page> }
}

const KEPT = '{"ok":true,"value":"kept"}'

const DRY = new ReadableStream<Page>()

const DONE: Promise<void> = Promise.resolve()

const TURNS: readonly number[] = Array.from({ length: 50 }, (_, turn) => turn)

const NEVER: Promise<never> = Promise.race([])

const MILL: Mill = {
  grind: JSON.parse.bind(JSON, KEPT),
  pour: DRY.values.bind(DRY),
  keep: JSON.parse,
  session: { end: JSON.parse.bind(JSON, BUSY) },
}

const MILL_COMMANDS = {
  grind: { grind: { description: 'Grinds.' } },
  pour: { pour: { description: 'Pours.', output: { 'line-stream': {} } } },
  keep: { keep: { description: 'Keeps a text.', input: { '0': { 'stdin-text': { description: 'The text.' } } } } },
} as const

const MILL_DATA = {
  name: 'mill',
  description: 'Grinds.',
  jsonSwitch: { flag: '--json', description: 'Print JSON.' },
  close: { session: { end: {} } },
  commands: MILL_COMMANDS,
} as const

const OPEN_MILL_DATA = { name: 'mill', description: 'Grinds.', commands: MILL_COMMANDS } as const

let answer: Promise<Page>

let give: (page: Page) => void

let closed: Promise<Page>

let shut: (page: Page) => void

let feed: TransformStream<Page, Page>

describe('an interrupted operation that has not stopped yet', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    void createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
  })

  it('an interrupt aborts the signal that create asked for', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'told to stop\n' }])
  })

  it('an interrupted command does not end before its operation stopped', () => {
    expect(process.state().endSignals).toStrictEqual([])
  })
})

describe('an interrupted operation that returns its result', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    give({ ok: true, value: 'late' })
    await running
  })

  it('an interrupted command closes the sdk once after the operation stopped', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'told to stop\n' }, { text: 'the session is busy\n' }])
  })

  it('an interrupted command ends the process by SIGINT', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })

  it('an interrupted command that cannot end by the signal exits 130', () => {
    expect(process.state().endCodes).toStrictEqual([130])
  })

  it('an interrupted command sets the exit code 130', () => {
    expect(process.state().exitCodes).toStrictEqual([130])
  })
})

describe('a terminated operation that fails', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGTERM')
    give({ ok: false, error: { kind: 'lost', message: 'the page is lost' } })
    await running
  })

  it('a terminated command ends the process by SIGTERM', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGTERM'])
  })

  it('a terminated command that cannot end by the signal exits 143', () => {
    expect(process.state().endCodes).toStrictEqual([143])
  })

  it('an operation that fails after an interrupt prints nothing', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'told to stop\n' }, { text: 'the session is busy\n' }])
  })
})

const quiet = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('an interrupted operation of a CLI with nothing to close', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: quiet } }).runCli(
      { ...INPUT, argv: ['grind'] },
      OPEN_MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    give({ ok: true, value: 'late' })
    await running
  })

  it('an operation that returns its result after an interrupt prints nothing', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'told to stop\n' }])
  })

  it('an operation that stops in time after an interrupt leaves no wait open', () => {
    expect(quiet.state().pending).toStrictEqual([])
  })
})

describe('an interrupted stream', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    feed = new TransformStream()
    const writer = feed.writable.getWriter()
    void writer.write({ ok: true, value: 'one' })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['pour'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, pour: feed.readable.values.bind(feed.readable) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    void writer.write({ ok: true, value: 'two' })
    await running
  })

  it('an interrupted stream keeps the items already written and writes no more', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'one\n' }, { text: 'told to stop\n' }, { text: 'the session is busy\n' }])
  })
})

describe('an interrupted stream that does not end', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    feed = new TransformStream()
    const writer = feed.writable.getWriter()
    void writer.write({ ok: true, value: 'one' })
    const stuck = Object.assign(feed.readable.values(), { return: NEVER.finally.bind(NEVER) })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['pour'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, pour: stuck[Symbol.asyncIterator].bind(stuck) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    void writer.write({ ok: true, value: 'two' })
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('5000'))
    await running
  })

  it('a stream that does not end when it is told to is left behind after 5 seconds and the sdk is closed', () => {
    expect(terminal.state().output).toMatchObject([
      { text: 'one\n' },
      { text: 'told to stop\n' },
      { text: 'the command did not stop within 5 seconds\n' },
      { text: 'the session is busy\n' },
    ])
  })
})

describe('an operation that ignores the abort', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('5000'))
    await running
  })

  it('an operation that ignores the abort is left behind after 5 seconds with a message', () => {
    expect(terminal.state().output).toMatchObject([
      { text: 'told to stop\n' },
      { text: 'the command did not stop within 5 seconds\n' },
      { text: 'the session is busy\n' },
    ])
  })

  it('an operation that is left behind ends the process by the signal', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

const STUCK_MILL: Mill = { ...MILL, keep: Reflect.apply.bind(Reflect, NEVER.finally.bind(NEVER), undefined, []) }

describe('an operation that has read stdin and ignores the abort', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['keep'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: STUCK_MILL }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('5000'))
    await running
  })

  it('an operation that has read stdin is waited for after an interrupt', () => {
    expect(terminal.state().output).toMatchObject([
      { text: 'told to stop\n' },
      { text: 'the command did not stop within 5 seconds\n' },
      { text: 'the session is busy\n' },
    ])
  })
})

describe('an operation that stops just before 5 seconds', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('4999'))
    await TURNS.reduce(async turn => turn, DONE)
    give({ ok: true, value: 'late' })
    await running
  })

  it('an operation that stops just before 5 seconds is not left behind', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'told to stop\n' }, { text: 'the session is busy\n' }])
  })
})

describe('an operation that ignores the abort with the json switch', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind', '--json'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('5000'))
    await running
  })

  it('with the json switch an operation that is left behind is JSON on stderr', () => {
    expect(terminal.state().output).toMatchObject([
      { text: 'told to stop\n' },
      { text: '{"error":{"kind":"stop-timed-out","message":"the command did not stop within 5 seconds"}}\n' },
      { text: '{"error":{"kind":"busy","message":"the session is busy"}}\n' },
    ])
  })
})

describe('an interrupted CLI whose create did not ask for the signal', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      () => ({ ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }),
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await running
  })

  it('an sdk that did not ask for the signal is closed without waiting for the operation', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the session is busy\n' }])
  })

  it('an sdk that did not ask for the signal ends by the signal', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

describe('a CLI with nothing to stop or close', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ ...RUNNING, interrupts: [{ kind: 'received', signal: 'SIGINT' }] })
    answer = new Promise(resolve => {
      give = resolve
    })
    void createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      OPEN_MILL_DATA,
      () => ({ ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }),
    )
    await TURNS.reduce(async turn => turn, DONE)
  })

  it('a command with nothing to stop or close does not listen for an interrupt', () => {
    expect(process.state().interrupts).toStrictEqual([{ kind: 'received', signal: 'SIGINT' }])
  })
})

describe('the help of a CLI that stops its sdk', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ ...RUNNING, interrupts: [{ kind: 'received', signal: 'SIGINT' }] })
    answer = new Promise(resolve => {
      give = resolve
    })
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['--help'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }
      },
    )
  })

  it('the help does not listen for an interrupt', () => {
    expect(process.state().interrupts).toStrictEqual([{ kind: 'received', signal: 'SIGINT' }])
  })
})

const idle = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

const IDLE_MILL: Mill = { ...MILL, keep: Reflect.apply.bind(Reflect, idle.wait, undefined, [durationOf('1000')]) }

describe('an interrupt while stdin is read', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ ...RUNNING, interrupts: [{ kind: 'received', signal: 'SIGINT' }] })
    answer = new Promise(resolve => {
      give = resolve
    })
    await createCliRunner({
      ports: { terminal, process, files, clock: idle },
    }).runCli({ ...INPUT, argv: ['keep'] }, MILL_DATA, (_config, report, stopSignal) => {
      stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
      return { ok: true, value: IDLE_MILL }
    })
  })

  it('an interrupt while stdin is read does not start the operation', () => {
    expect(idle.state().now).toBe(0)
  })

  it('an interrupt while stdin is read stops and closes the sdk', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'told to stop\n' }, { text: 'the session is busy\n' }])
  })

  it('an interrupt while stdin is read ends the process by the signal', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

describe('an interrupt while the result is written', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, writes: { kind: 'held', pending: [] } })
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      OPEN_MILL_DATA,
      (_config, _report, stopSignal) => {
        stopSignal()
        return { ok: true, value: MILL }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    terminal.release()
    await running
  })

  it('an interrupt while the result is written ends the process by the signal', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })

  it('a write that had begun is not cut by an interrupt', () => {
    expect(terminal.state().output).toMatchObject([{ text: '"kept"\n' }])
  })
})

describe('a SIGTERM while an interrupted command is closed', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    closed = new Promise(resolve => {
      shut = resolve
    })
    void createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer), session: { end: closed.finally.bind(closed) } } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    give({ ok: true, value: 'late' })
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('1000'))
    process.interrupt('SIGTERM')
    await TURNS.reduce(async turn => turn, DONE)
  })

  it('a SIGTERM while an interrupted command is closed is ignored', () => {
    expect(process.state().endSignals).toStrictEqual([])
  })
})

describe('a close that ends after a SIGTERM that is ignored', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    closed = new Promise(resolve => {
      shut = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer), session: { end: closed.finally.bind(closed) } } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    give({ ok: true, value: 'late' })
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGTERM')
    await TURNS.reduce(async turn => turn, DONE)
    shut({ ok: false, error: { kind: 'busy', message: 'the session is busy' } })
    await running
  })

  it('a close that fails after an interrupt writes its message and ends the process by the signal', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'told to stop\n' }, { text: 'the session is busy\n' }])
  })

  it('the process ends by the first signal after a later one is ignored', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

describe('a SIGINT 49 ms after the first signal', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    closed = new Promise(resolve => {
      shut = resolve
    })
    void createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer), session: { end: closed.finally.bind(closed) } } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    give({ ok: true, value: 'late' })
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('49'))
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
  })

  it('a SIGINT within 50 ms of the first signal is ignored', () => {
    expect(process.state().endSignals).toStrictEqual([])
  })
})

describe('a SIGINT 50 ms after the first signal', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    closed = new Promise(resolve => {
      shut = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer), session: { end: closed.finally.bind(closed) } } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    give({ ok: true, value: 'late' })
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('50'))
    process.interrupt('SIGINT')
    await running
  })

  it('a SIGINT 50 ms after the first signal ends the process without waiting for the close', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })

  it('a SIGINT 50 ms after the first signal exits 130 when the process cannot end by it', () => {
    expect(process.state().endCodes).toStrictEqual([130])
  })
})

describe('a close that ends after the process was ended at once', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    closed = new Promise(resolve => {
      shut = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer), session: { end: closed.finally.bind(closed) } } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    give({ ok: true, value: 'late' })
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('50'))
    process.interrupt('SIGINT')
    await running
    shut({ ok: false, error: { kind: 'busy', message: 'the session is busy' } })
    await TURNS.reduce(async turn => turn, DONE)
  })

  it('a process that was ended at once is not ended again', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

describe('a SIGINT 50 ms after a SIGTERM', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    closed = new Promise(resolve => {
      shut = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer), session: { end: closed.finally.bind(closed) } } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGTERM')
    give({ ok: true, value: 'late' })
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('50'))
    process.interrupt('SIGINT')
    await running
  })

  it('a SIGINT 50 ms after a SIGTERM ends the process by SIGTERM', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGTERM'])
  })
})

describe('an interrupt while the sdk is closed after a result', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    closed = new Promise(resolve => {
      shut = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, session: { end: closed.finally.bind(closed) } } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    shut({ ok: true, value: 'closed' })
    await running
  })

  it('an interrupt while the sdk is closed after a result keeps the exit code of the result', () => {
    expect(process.state().endCodes).toStrictEqual([0])
  })

  it('an interrupt while the sdk is closed after a result does not abort the signal', () => {
    expect(terminal.state().output).toMatchObject([{ text: '"kept"\n' }])
  })
})

describe('a second SIGINT while the sdk is closed after a result', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    answer = new Promise(resolve => {
      give = resolve
    })
    closed = new Promise(resolve => {
      shut = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, session: { end: closed.finally.bind(closed) } } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('50'))
    process.interrupt('SIGINT')
    await running
  })

  it('a second SIGINT while the sdk is closed after a result ends the process by SIGINT', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

const NEVER_ABORTED = { signal: new AbortController().signal }

const LONG = 'é'.repeat(40_000)

const late = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('an interrupt that waits while an operation keeps the process busy', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    void late.abortableWait(durationOf('1'), NEVER_ABORTED).then(process.interrupt.bind(process, 'SIGINT'))
    await createCliRunner({ ports: { terminal, process, files, clock: late } }).runCli(
      { ...INPUT, argv: ['grind'] },
      OPEN_MILL_DATA,
      (_config, _report, stopSignal) => {
        stopSignal()
        return { ok: true, value: MILL }
      },
    )
  })

  it('an interrupt during an operation without a pause prints no result', () => {
    expect(terminal.state().output).toStrictEqual([])
  })

  it('an interrupt during an operation without a pause ends the process by the signal', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

const written = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('an interrupt that waits while the result is written', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    void written.abortableWait(durationOf('3'), NEVER_ABORTED).then(process.interrupt.bind(process, 'SIGINT'))
    await createCliRunner({ ports: { terminal, process, files, clock: written } }).runCli(
      { ...INPUT, argv: ['grind'] },
      OPEN_MILL_DATA,
      (_config, _report, stopSignal) => {
        stopSignal()
        return { ok: true, value: MILL }
      },
    )
  })

  it('an interrupt during the write of a result keeps what was written', () => {
    expect(terminal.state().output).toMatchObject([{ text: '"kept"\n' }])
  })

  it('an interrupt during the write of a result ends the process by the signal', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

const slow = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('an interrupt while a long result is written', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, writes: { kind: 'held', pending: [] } })
    process = createMemoryOwnProcess(RUNNING)
    const running = createCliRunner({ ports: { terminal, process, files, clock: slow } }).runCli(
      { ...INPUT, argv: ['grind'] },
      OPEN_MILL_DATA,
      (_config, _report, stopSignal) => {
        stopSignal()
        return { ok: true, value: { ...MILL, grind: JSON.parse.bind(JSON, JSON.stringify({ ok: true, value: LONG })) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    slow.advance(durationOf('50'))
    void slow.abortableWait(durationOf('1'), NEVER_ABORTED).then(process.interrupt.bind(process, 'SIGINT'))
    terminal.release()
    await running
  })

  it('an interrupt while a long result is written stops at the next piece', () => {
    expect(terminal.state().output).toHaveLength(1)
  })

  it('a piece of a long result has 16384 characters', () => {
    expect(terminal.state()).toHaveProperty('output.0.text.length', 16_384)
  })

  it('an interrupt while a long result is written ends the process by the signal', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

describe('a long result with a character of two units at the end of a piece', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      OPEN_MILL_DATA,
      () => ({
        ok: true,
        value: { ...MILL, grind: JSON.parse.bind(JSON, JSON.stringify({ ok: true, value: `${'e'.repeat(16_382)}😀 end` })) },
      }),
    )
  })

  it('a character of two units is not split between two pieces', () => {
    expect(terminal.state()).toHaveProperty('output.1.text', ' end"\n')
  })
})

const pouring = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('an interrupt that waits while a stream is printed without a pause', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    feed = new TransformStream()
    const writer = feed.writable.getWriter()
    const running = createCliRunner({ ports: { terminal, process, files, clock: pouring } }).runCli(
      { ...INPUT, argv: ['pour'] },
      OPEN_MILL_DATA,
      (_config, _report, stopSignal) => {
        stopSignal()
        return { ok: true, value: { ...MILL, pour: feed.readable.values.bind(feed.readable) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    pouring.advance(durationOf('1'))
    void writer.write({ ok: true, value: 'slow' })
    void writer.write({ ok: true, value: 'quick' })
    await TURNS.reduce(async turn => turn, DONE)
    pouring.advance(durationOf('49'))
    void pouring.abortableWait(durationOf('1'), NEVER_ABORTED).then(process.interrupt.bind(process, 'SIGINT'))
    writer.releaseLock()
    const items = ReadableStream.from<Page>(Array.from({ length: 20 }, () => ({ ok: true, value: 'item' })))
    void Promise.allSettled([items.pipeTo(feed.writable)])
    await running
  })

  it('an interrupt during a stream without a pause stops it at the first item after 50 ms', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'slow\n' }, { text: 'quick\n' }])
  })

  it('an interrupt during a stream without a pause ends the process by the signal', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

const dripping = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('an interrupt that waits while a stream of slow items is printed', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, writes: { kind: 'held', pending: [] } })
    process = createMemoryOwnProcess(RUNNING)
    feed = new TransformStream()
    const writer = feed.writable.getWriter()
    const running = createCliRunner({ ports: { terminal, process, files, clock: dripping } }).runCli(
      { ...INPUT, argv: ['pour'] },
      OPEN_MILL_DATA,
      (_config, _report, stopSignal) => {
        stopSignal()
        return { ok: true, value: { ...MILL, pour: feed.readable.values.bind(feed.readable) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    dripping.advance(durationOf('1'))
    void writer.write({ ok: true, value: 'one' })
    void writer.write({ ok: true, value: 'two' })
    await TURNS.reduce(async turn => turn, DONE)
    dripping.advance(durationOf('49'))
    void dripping.abortableWait(durationOf('1'), NEVER_ABORTED).then(process.interrupt.bind(process, 'SIGINT'))
    terminal.release()
    await running
  })

  it('an interrupt during a stream of slow items stops it at the next item', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'one\n' }])
  })
})

const steady = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('a stream that takes 49 ms', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    feed = new TransformStream()
    const writer = feed.writable.getWriter()
    const running = createCliRunner({ ports: { terminal, process, files, clock: steady } }).runCli(
      { ...INPUT, argv: ['pour'] },
      OPEN_MILL_DATA,
      (_config, _report, stopSignal) => {
        stopSignal()
        return { ok: true, value: { ...MILL, pour: feed.readable.values.bind(feed.readable) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    steady.advance(durationOf('49'))
    void writer.write({ ok: true, value: 'one' })
    void writer.close()
    await running
  })

  it('a stream that takes less than 50 ms waits only 2 ms at its end', () => {
    expect(steady.state().monotonic).toBe(51)
  })
})

const resumed = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('a stream whose items come at once after 50 ms', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    feed = new TransformStream()
    const writer = feed.writable.getWriter()
    const running = createCliRunner({ ports: { terminal, process, files, clock: resumed } }).runCli(
      { ...INPUT, argv: ['pour'] },
      OPEN_MILL_DATA,
      (_config, _report, stopSignal) => {
        stopSignal()
        return { ok: true, value: { ...MILL, pour: feed.readable.values.bind(feed.readable) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    resumed.advance(durationOf('50'))
    void writer.write({ ok: true, value: 'one' })
    void writer.write({ ok: true, value: 'two' })
    void writer.write({ ok: true, value: 'three' })
    void writer.close()
    await running
  })

  it('the 50 ms until the next turn count from the last turn', () => {
    expect(resumed.state().monotonic).toBe(53)
  })
})

describe('a long result without a reader', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal({ ...OPEN, closed: ['stdout'] })
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      OPEN_MILL_DATA,
      () => ({
        ok: true,
        value: { ...MILL, grind: JSON.parse.bind(JSON, JSON.stringify({ ok: true, value: LONG })) },
      }),
    )
  })

  it('a long result without a reader exits 141', () => {
    expect(process.state().exitCodes).toStrictEqual([141])
  })
})

const untouched = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('a command of a CLI with nothing to stop or close', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: untouched } }).runCli(
      { ...INPUT, argv: ['grind'] },
      OPEN_MILL_DATA,
      () => ({ ok: true, value: MILL }),
    )
  })

  it('a CLI that does not listen for an interrupt does not wait', () => {
    expect(untouched.state().monotonic).toBe(0)
  })
})

const fast = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('a stream of a thousand items that takes no time', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    const poured = ReadableStream.from<Page>(Array.from({ length: 1000 }, () => ({ ok: true, value: 'item' })))
    await createCliRunner({ ports: { terminal, process, files, clock: fast } }).runCli({ ...INPUT, argv: ['pour'] }, MILL_DATA, () => ({
      ok: true,
      value: { ...MILL, pour: poured.values.bind(poured) },
    }))
  })

  it('a stream does not wait at every item', () => {
    expect(fast.state().monotonic).toBeLessThan(50)
  })
})

describe('a SIGINT 50 ms after the first signal and 1 ms after another', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    closed = new Promise(resolve => {
      shut = resolve
    })
    void createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, _report, stopSignal) => {
        stopSignal()
        return { ok: true, value: { ...MILL, grind: NEVER.finally.bind(NEVER), session: { end: closed.finally.bind(closed) } } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('49'))
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('1'))
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
  })

  it('the 50 ms count from the first signal and not from a later one', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

describe('a process port that cannot listen', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({
      ...RUNNING,
      interrupts: [
        { kind: 'receive-failed', message: 'no signals' },
        { kind: 'received', signal: 'SIGINT' },
      ],
    })
    answer = new Promise(resolve => {
      give = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    give({ ok: true, value: 'late' })
    await running
  })

  it('a command goes on when the process port cannot listen for an interrupt', () => {
    expect(terminal.state().output).toMatchObject([{ text: '"late"\n' }, { text: 'the session is busy\n' }])
  })

  it('a process port that cannot listen is not asked again', () => {
    expect(process.state().interrupts).toStrictEqual([{ kind: 'received', signal: 'SIGINT' }])
  })
})

describe('a process port that cannot listen after the first signal', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({
      ...RUNNING,
      interrupts: [
        { kind: 'received', signal: 'SIGINT' },
        { kind: 'receive-failed', message: 'no signals' },
        { kind: 'received', signal: 'SIGINT' },
      ],
    })
    answer = new Promise(resolve => {
      give = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['grind'] },
      MILL_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        stopSignal().addEventListener('abort', give.bind(undefined, { ok: true, value: 'late' }))
        return { ok: true, value: { ...MILL, grind: answer.finally.bind(answer) } }
      },
    )
    await running
  })

  it('an interrupted command is closed when the process port cannot listen again', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'told to stop\n' }, { text: 'the session is busy\n' }])
  })

  it('an interrupted command ends by the first signal when the process port cannot listen again', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })

  it('a process port that cannot listen after the first signal is not asked a third time', () => {
    expect(process.state().interrupts).toStrictEqual([{ kind: 'received', signal: 'SIGINT' }])
  })
})

type Ended =
  | { readonly ok: true; readonly value: AttachedEnding }
  | { readonly ok: false; readonly error: { readonly kind: 'not-started'; readonly message: string } }

interface Launcher {
  readonly open: () => Ended | Promise<Ended>
  readonly session: { readonly end: () => Page | Promise<Page> }
}

const LAUNCHER_COMMANDS = {
  open: {
    open: { description: 'Opens a shell.', output: { 'child-ending': {} }, exits: { 'not-started': 4 }, defectExit: 9 },
    trace: { description: 'Opens a shell and prints how it ended.' },
  },
} as const

const LAUNCHER_DATA = {
  name: 'launcher',
  description: 'Opens programs.',
  jsonSwitch: { flag: '--json', description: 'Print JSON.' },
  commands: LAUNCHER_COMMANDS,
} as const

const CLOSED_LAUNCHER_DATA = { ...LAUNCHER_DATA, close: { session: { end: {} } } } as const

const LAUNCHER: Launcher = {
  open: JSON.parse.bind(JSON, '{"ok":true,"value":{"kind":"exited","exitCode":3}}'),
  session: { end: JSON.parse.bind(JSON, BUSY) },
}

const QUIT: Launcher = { ...LAUNCHER, open: JSON.parse.bind(JSON, '{"ok":true,"value":{"kind":"signalled","signal":"SIGQUIT"}}') }

const SIGNALLED: Launcher = { ...LAUNCHER, open: JSON.parse.bind(JSON, '{"ok":true,"value":{"kind":"signalled","signal":"SIGUSR1"}}') }

const UNSTARTED: Launcher = {
  ...LAUNCHER,
  open: JSON.parse.bind(JSON, '{"ok":false,"error":{"kind":"not-started","message":"there is no shell"}}'),
}

const UNTOLD: Launcher = { ...LAUNCHER, open: JSON.parse.bind(JSON, '{"ok":true,"value":"gone"}') }

const CONTENT: Launcher = { ...LAUNCHER, open: JSON.parse.bind(JSON, '{"ok":true,"value":{"kind":"exited","exitCode":0}}') }

const STRAY: Launcher = { ...LAUNCHER, open: JSON.parse.bind(JSON, '{"ok":true,"value":{"kind":"exited","exitCode":999}}') }

const LINGERING: Launcher = { ...LAUNCHER, session: { end: NEVER.finally.bind(NEVER) } }

const BROKEN: Launcher = { ...LINGERING, open: Reflect.apply.bind(Reflect, Promise.reject.bind(Promise, 'no terminal'), undefined, []) }

const LEFT: Ended = { ok: true, value: { kind: 'exited', exitCode: 3 } }

const ABORTING = new AbortController()

let child: Promise<Ended>

let leave: (ended: Ended) => void

describe('a child that exited', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['--json', 'open'] },
      LAUNCHER_DATA,
      () => ({ ok: true, value: LAUNCHER }),
    )
  })

  it('a child-ending command writes nothing', () => {
    expect(terminal.state().output).toStrictEqual([])
  })

  it('a child-ending command exits the code of the child', () => {
    expect(process.state().endCodes).toStrictEqual([3])
  })

  it('a child-ending command sets the code of the child before it ends', () => {
    expect(process.state().exitCodes).toStrictEqual([3])
  })
})

describe('a child that a signal ended', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['open'] },
      CLOSED_LAUNCHER_DATA,
      () => ({
        ok: true,
        value: QUIT,
      }),
    )
  })

  it('a child-ending command ends by the signal that ended the child', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGQUIT'])
  })

  it('a child-ending command that cannot end by the signal of the child exits 128 plus its number', () => {
    expect(process.state().endCodes).toStrictEqual([131])
  })

  it('a close that fails after a signal ended the child writes its message', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the session is busy\n' }])
  })
})

describe('a child that a signal without a known number ended', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli({ ...INPUT, argv: ['open'] }, LAUNCHER_DATA, () => ({
      ok: true,
      value: SIGNALLED,
    }))
  })

  it('a child-ending command ends by a signal without a known number', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGUSR1'])
  })

  it('a child-ending command that cannot end by a signal without a known number exits the defect code', () => {
    expect(process.state().endCodes).toStrictEqual([9])
  })
})

describe('a child that cannot be started', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli({ ...INPUT, argv: ['open'] }, LAUNCHER_DATA, () => ({
      ok: true,
      value: UNSTARTED,
    }))
  })

  it('a child that cannot be started is a failure of the operation', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'there is no shell\n' }])
  })

  it('a child that cannot be started exits the code of its failure', () => {
    expect(process.state().endCodes).toStrictEqual([4])
  })
})

describe('a child-ending command whose operation does not say how the child ended', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli({ ...INPUT, argv: ['open'] }, LAUNCHER_DATA, () => ({
      ok: true,
      value: UNTOLD,
    }))
  })

  it('a result that does not say how the child ended exits the defect code', () => {
    expect(process.state().endCodes).toStrictEqual([9])
  })

  it('a result that does not say how the child ended writes that', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the result does not say how the child ended\n' }])
  })
})

describe('a child-ending command with the JSON switch whose operation does not say how the child ended', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['--json', 'open'] },
      LAUNCHER_DATA,
      () => ({ ok: true, value: UNTOLD }),
    )
  })

  it('a result that does not say how the child ended is written as JSON with the JSON switch', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '{"error":{"kind":"not-child-ending","message":"the result does not say how the child ended"}}\n' },
    ])
  })
})

describe('a child whose exit code is not one of a process', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli({ ...INPUT, argv: ['open'] }, LAUNCHER_DATA, () => ({
      ok: true,
      value: STRAY,
    }))
  })

  it('a child-ending command whose child has an exit code that no process has exits the defect code', () => {
    expect(process.state().endCodes).toStrictEqual([9])
  })
})

describe('an interrupt while a child runs', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    child = new Promise(resolve => {
      leave = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['open'] },
      LAUNCHER_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...LAUNCHER, open: child.finally.bind(child) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    leave(LEFT)
    await running
  })

  it('an interrupt does not abort a child-ending command', () => {
    expect(terminal.state().output).toStrictEqual([])
  })

  it('a child-ending command that was interrupted exits the code of the child', () => {
    expect(process.state().endCodes).toStrictEqual([3])
  })
})

describe('an interrupt of a child-ending command whose create did not ask for the signal', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ ...RUNNING, interrupts: [{ kind: 'received', signal: 'SIGINT' }] })
    child = new Promise(resolve => {
      leave = resolve
    })
    void createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli({ ...INPUT, argv: ['open'] }, LAUNCHER_DATA, () => ({
      ok: true,
      value: { ...LAUNCHER, open: child.finally.bind(child) },
    }))
    await TURNS.reduce(async turn => turn, DONE)
  })

  it('a child-ending command listens for an interrupt although create did not ask for the signal', () => {
    expect(process.state().interrupts).toStrictEqual([])
  })
})

describe('three interrupts and a termination while a child runs', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    child = new Promise(resolve => {
      leave = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['open'] },
      CLOSED_LAUNCHER_DATA,
      () => ({ ok: true, value: { ...LAUNCHER, open: child.finally.bind(child) } }),
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('50'))
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('50'))
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGTERM')
    await TURNS.reduce(async turn => turn, DONE)
    leave(LEFT)
    await running
  })

  it('a child-ending command waits again after every SIGINT', () => {
    expect(process.state()).toMatchObject({ endSignals: ['SIGTERM'], endCodes: [143] })
  })
})

const blocked = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('an interrupt that waits while the operation keeps the process busy', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    void blocked.abortableWait(durationOf('2'), { signal: ABORTING.signal }).then(process.interrupt.bind(process, 'SIGINT'))
    await createCliRunner({ ports: { terminal, process, files, clock: blocked } }).runCli(
      { ...INPUT, argv: ['open'] },
      LAUNCHER_DATA,
      () => ({ ok: true, value: LAUNCHER }),
    )
  })

  it('an interrupt that is seen only after the operation returned does not change how a child-ending command ends', () => {
    expect(process.state()).toMatchObject({ endSignals: [], endCodes: [3] })
  })
})

const behind = createMemoryClock({ now: 0, monotonic: 0, pending: [] })

describe('an interrupt that waited for the operation and one more while the close runs', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    void behind.abortableWait(durationOf('2'), { signal: ABORTING.signal }).then(process.interrupt.bind(process, 'SIGINT'))
    const running = createCliRunner({ ports: { terminal, process, files, clock: behind } }).runCli(
      { ...INPUT, argv: ['open'] },
      CLOSED_LAUNCHER_DATA,
      () => ({ ok: true, value: LINGERING }),
    )
    await TURNS.reduce(async turn => turn, DONE)
    behind.advance(durationOf('50'))
    await TURNS.reduce(async turn => turn, DONE)
    behind.advance(durationOf('50'))
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    behind.advance(durationOf('5000'))
    await running
  })

  it('an interrupt that the child also received does not count as the first of two during the close', () => {
    expect(process.state()).toMatchObject({ endSignals: [], endCodes: [3] })
  })
})

describe('two interrupts while the close after a child runs', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['open'] },
      CLOSED_LAUNCHER_DATA,
      () => ({ ok: true, value: LINGERING }),
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('50'))
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('5000'))
    await running
  })

  it('a second SIGINT 50 ms after the first ends a child-ending command while its close runs', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

describe('two interrupts while the close after a broken child-ending operation runs', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['open'] },
      CLOSED_LAUNCHER_DATA,
      () => ({ ok: true, value: BROKEN }),
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('50'))
    process.interrupt('SIGINT')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('5000'))
    await running
  })

  it('a second SIGINT 50 ms after the first ends a child-ending command whose operation broke', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGINT'])
  })
})

describe('a child-ending command of a CLI that closes its sdk', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({
      ...RUNNING,
      interrupts: [
        { kind: 'receive-failed', message: 'no signals' },
        { kind: 'receive-failed', message: 'still no signals' },
      ],
    })
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['open'] },
      CLOSED_LAUNCHER_DATA,
      () => ({ ok: true, value: LAUNCHER }),
    )
  })

  it('a child-ending command of a CLI that closes its sdk listens once', () => {
    expect(process.state().interrupts).toStrictEqual([{ kind: 'receive-failed', message: 'still no signals' }])
  })
})

describe('a child-ending command whose process port cannot listen', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess({ ...RUNNING, interrupts: [{ kind: 'receive-failed', message: 'no signals' }] })
    child = new Promise(resolve => {
      leave = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['open'] },
      LAUNCHER_DATA,
      () => ({ ok: true, value: { ...LAUNCHER, open: child.finally.bind(child) } }),
    )
    await TURNS.reduce(async turn => turn, DONE)
    leave(LEFT)
    await running
  })

  it('a child-ending command whose listening for a signal fails exits the code of the child', () => {
    expect(process.state()).toMatchObject({ interrupts: [], endCodes: [3] })
  })
})

describe('a close that fails after a child exited 0', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['open'] },
      CLOSED_LAUNCHER_DATA,
      () => ({ ok: true, value: CONTENT }),
    )
  })

  it('a close that fails after a child that exited 0 exits the defect code of the command', () => {
    expect(process.state().endCodes).toStrictEqual([9])
  })
})

describe('a termination while a child runs', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    child = new Promise(resolve => {
      leave = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['open'] },
      LAUNCHER_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...LAUNCHER, open: child.finally.bind(child) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGTERM')
    leave(LEFT)
    await running
  })

  it('a termination aborts a child-ending command', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'told to stop\n' }])
  })

  it('a terminated child-ending command ends by SIGTERM and not as its child', () => {
    expect(process.state()).toMatchObject({ endSignals: ['SIGTERM'], endCodes: [143] })
  })
})

describe('a SIGINT 50 ms after a termination while a child runs', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    child = new Promise(resolve => {
      leave = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['open'] },
      LAUNCHER_DATA,
      (_config, _report, stopSignal) => {
        stopSignal()
        return { ok: true, value: { ...LAUNCHER, open: child.finally.bind(child) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGTERM')
    await TURNS.reduce(async turn => turn, DONE)
    time.advance(durationOf('50'))
    process.interrupt('SIGINT')
    await running
  })

  it('a SIGINT 50 ms after a termination ends a child-ending command at once', () => {
    expect(process.state().endSignals).toStrictEqual(['SIGTERM'])
  })
})

describe('an interrupt of a command of another form while a child runs', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    child = new Promise(resolve => {
      leave = resolve
    })
    const running = createCliRunner({ ports: { terminal, process, files, clock: time } }).runCli(
      { ...INPUT, argv: ['trace'] },
      LAUNCHER_DATA,
      (_config, report, stopSignal) => {
        stopSignal().addEventListener('abort', report.bind(undefined, 'told to stop'))
        return { ok: true, value: { ...LAUNCHER, open: child.finally.bind(child) } }
      },
    )
    await TURNS.reduce(async turn => turn, DONE)
    process.interrupt('SIGINT')
    leave(LEFT)
    await running
  })

  it('an interrupt aborts a command of another form that attached a child', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'told to stop\n' }])
  })
})

interface Echoed<V> {
  readonly ok: true
  readonly value: V
}

interface Vault {
  readonly mirror: (answer: Echoed<{ readonly count: number; readonly level: 'low' | 'high' }>) => Echoed<unknown>
  readonly build: (answer: Echoed<{ readonly done: true }>) => Echoed<unknown>
  readonly page: (answer: Echoed<{ readonly number: number }>) => Echoed<unknown>
  readonly key: { readonly set: (answer: Echoed<{ readonly name: string; readonly secret: string }>) => Echoed<unknown> }
  readonly start: (answer: Echoed<{ readonly key: GivenOrAbsent<string>; readonly all: boolean }>) => Echoed<unknown>
}

const VAULT: Vault = {
  mirror: structuredClone,
  build: structuredClone,
  page: structuredClone,
  key: { set: structuredClone },
  start: structuredClone,
}

const KEYS = {
  name: 'vault',
  description: 'Keeps keys.',
  jsonSwitch: { flag: '--json', description: 'Print JSON.' },
  globals: {
    token: { string: { flag: '--token', env: 'VAULT_TOKEN', description: 'The token.', default: 'none' } },
    size: { number: { flag: '--size', env: 'VAULT_SIZE', description: 'The size.', default: 1 } },
    unit: { string: { flag: '-un', env: 'VAULT_UNIT', description: 'The unit.', default: 'kb' } },
  },
  groups: { key: 'Changes keys.' },
  commands: {
    mirror: {
      mirror: {
        description: 'Copies the keys.',
        input: {
          ok: { constant: { value: true as const } },
          value: {
            count: { number: { flag: '--count', description: 'How many.', default: 1 } },
            level: { choice: { flag: '--level', description: 'Which ones.', values: { low: {}, high: {} }, default: 'low' as const } },
          },
        },
      },
    },
    build: {
      build: {
        description: 'Builds the index.',
        input: { ok: { constant: { value: true as const } }, value: { done: { constant: { value: true as const } } } },
      },
    },
    page: {
      page: {
        description: 'Prints one page.',
        input: {
          ok: { constant: { value: true as const } },
          value: { number: { number: { position: 1, description: 'The page.' } } },
        },
      },
    },
    key: {
      set: {
        'key set': {
          description: 'Stores a key.',
          input: {
            ok: { constant: { value: true as const } },
            value: {
              name: { string: { position: 1, description: 'The name.' } },
              secret: { 'stdin-text': { description: 'The secret.' } },
            },
          },
        },
      },
    },
  },
}

const KEYS_WITH_START = {
  ...KEYS,
  commands: {
    ...KEYS.commands,
    start: {
      '': {
        description: 'Starts a session.',
        usageExit: 2,
        input: {
          ok: { constant: { value: true as const } },
          value: {
            key: { 'optional-string': { flag: '--key', aliases: ['-k'], description: 'The key.' } },
            all: { switch: { flag: '--all', aliases: ['-al'], negation: '--no-all', description: 'Every key.' } },
          },
        },
      },
    },
  },
}

describe('a mistyped command with an option', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['miror', '--token', 'abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a mistyped command is named without the words after it', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches 'miror'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a mistyped command with the json switch', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--json', 'miror', '--token', 'abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('with the json switch a mistyped command is named without the words after it', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '{"error":{"kind":"unknown-command","message":"no command matches \'miror\'"}}\n' },
    ])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a wrong word in a group with an option', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['key', 'st', '--token=abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a wrong word in a group is named with the group and without the words after it', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches 'key st'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an unknown option before the command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--tokn=abc', 'mirror'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an unknown option before the command is named without its value', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches '--tokn'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an unknown option with a value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', '--tokn=abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an unknown option is named without its value', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the option --tokn is unknown\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an unknown short flag with a value joined to it', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['mirror', '-tabc'] }, KEYS, () => ({
      ok: true,
      value: VAULT,
    }))
  })

  it('a value joined to a short flag is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the option -t… is unknown\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a global option with a value after the command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', '--token=abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a global option after the command is named without its value', () => {
    expect(terminal.state().output).toMatchObject([{ text: '--token is a global option: put it before the command and its options\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a global option with one dash and two letters after the command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['mirror', '-un=abc'] }, KEYS, () => ({
      ok: true,
      value: VAULT,
    }))
  })

  it('a global flag with one dash and more letters is named whole', () => {
    expect(terminal.state().output).toMatchObject([{ text: '-un is a global option: put it before the command and its options\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a global option after the words of a group', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['key', '--token=abc', 'set'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a global option after the words of a group is named without its value', () => {
    expect(terminal.state().output).toMatchObject([{ text: '--token is a global option: put it before the command and its options\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a number option followed by another option', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', '--count', '--token=abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an option that is read as the value of a number is named without its value', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the option --count takes a number, not '--token'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a choice followed by another option', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', '--level', '--token=abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an option that is read as the value of a choice is named without its value', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the option --level takes one of 'low', 'high', not '--token'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a number global followed by another option', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--size', '--token=abc', 'mirror'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an option that is read as the value of a global is named without its value', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the global option --size takes a number, not '--token'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a number argument that looks like an option', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['page', '--', '--token=abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an option that is read as an argument is named without its value', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the argument <number> takes a number, not '--token'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a mistyped negative number', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', '--count', '-5x'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a mistyped negative number is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the option --count takes a number\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a word after an option of the command with no words', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--key', 'abc', 'zzz'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a word after an option of the command with no words is named without the value of the option', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches 'zzz'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an option of the command with no words before another command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--key', 'abc', 'build'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an option of the command with no words before another command is named without its value', () => {
    expect(terminal.state().output).toMatchObject([
      { text: "--key is given before 'build': put the command first, then its own options\n" },
    ])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an option of the command with no words with an equals sign before another command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--key=abc', 'build', '--zzz=abc'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an option with an equals sign before another command is named without its value', () => {
    expect(terminal.state().output).toMatchObject([
      { text: "--key is given before 'build': put the command first, then its own options\n" },
    ])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an option before another command with the json switch', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--json', '--key=abc', 'build'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('with the json switch an option before another command has its own kind', () => {
    expect(terminal.state().output).toMatchObject([
      {
        text: '{"error":{"kind":"option-before-command","message":"--key is given before \'build\': put the command first, then its own options"}}\n',
      },
    ])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an alias before another command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['-k', 'abc', 'build'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an alias before another command is named by its flag', () => {
    expect(terminal.state().output).toMatchObject([
      { text: "--key is given before 'build': put the command first, then its own options\n" },
    ])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a switch before another command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--no-all', 'build'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a switch before another command is named', () => {
    expect(terminal.state().output).toMatchObject([
      { text: "--all is given before 'build': put the command first, then its own options\n" },
    ])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a global before an option that stands before a command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--token', 'abc', '--key', 'abc', 'build'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a global before an option that stands before a command is not named', () => {
    expect(terminal.state().output).toMatchObject([
      { text: "--key is given before 'build': put the command first, then its own options\n" },
    ])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an option before the name of a group', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--key', 'abc', 'key'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an option before the name of a group is named', () => {
    expect(terminal.state().output).toMatchObject([{ text: "--key is given before 'key': put the command first, then its own options\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an option before a command of a group with an argument', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--key', 'abc', 'key', 'set', 'billing'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an option before a command of a group is named with the words of the command only', () => {
    expect(terminal.state().output).toMatchObject([
      { text: "--key is given before 'key set': put the command first, then its own options\n" },
    ])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an option before a wrong word in a group', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--key', 'abc', 'key', 'zzz'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a wrong word in a group after an option is the mistake', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches 'key zzz'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a command name after a double dash', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--key=abc', '--', 'build', 'abc'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a command name after a double dash is not read as a command', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches '-- build'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a word before an unknown option with a value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--all', 'zzz', '--tokn=abc'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a word before an unknown option with a value is still the mistake', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches 'zzz'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a switch with a value before a global and its value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--all=true', '--token', 'abc'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a global option after a switch with a value is named without its value', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches '--token'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a switch with a value before a global and another command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--all=true', '--token', 'abc', 'build'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a global option between a switch with a value and a command is named without its value', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches '--token'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a switch with a value before an unknown option and its value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--all=true', '--tokn', 'abc'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an unknown option after a switch with a value is named without its value', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches '--tokn'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a word between two options that start with the same letter', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['-al', 'zzz', '-abc'] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a word after an option that starts with the same letter as an unknown one is still the mistake', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches 'zzz'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an unknown option that starts with the same letter as a global that is read as a value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', '--count', '-un', '-uabc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a global option that is read as a value is not misplaced', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the option -u… is unknown\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

const PEM = '-----BEGIN MADE UP KEY-----\nabc\n-----END MADE UP KEY-----\n'

const KEYS_WITH_DIGITS = {
  ...KEYS,
  globals: { ...KEYS.globals, code: { 'optional-string': { flag: '--2fa', env: 'VAULT_CODE', description: 'The code.' } } },
}

interface Watcher {
  readonly watch: (input: { readonly limit: number }) => AsyncIterable<Page>
}

const WATCHER: Watcher = { watch: MILL.pour }

const KEYS_WITH_A_STREAM = {
  name: 'vault',
  description: 'Keeps keys.',
  globals: KEYS_WITH_DIGITS.globals,
  commands: {
    watch: {
      watch: {
        description: 'Watches keys.',
        input: { limit: { number: { flag: '--limit', description: 'How many keys.' } } },
        output: { 'line-stream': {} },
      },
    },
  },
}

describe('a key with dashes as an argument', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['key', 'set', 'billing', PEM] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a word with dashes that is no option name is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'an option is unknown\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a key with dashes as an argument with the json switch', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--json', 'key', 'set', 'billing', PEM] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('with the json switch a word with dashes that is no option name is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"error":{"kind":"unknown-option","message":"an option is unknown"}}\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a value with two dashes and a space', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['mirror', '--abc def'] }, KEYS, () => ({
      ok: true,
      value: VAULT,
    }))
  })

  it('a word with two dashes and a space is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'an option is unknown\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a value with two dashes joined with a colon', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', '--tokn:abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a value joined with a colon is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'an option is unknown\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a value with two dashes joined without a sign', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['mirror', '--toknabc'] }, KEYS, () => ({
      ok: true,
      value: VAULT,
    }))
  })

  it('a value joined to an option name is read as part of the name', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the option --toknabc is unknown\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a word with a dash and a digit', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['mirror', '-9abc'] }, KEYS, () => ({
      ok: true,
      value: VAULT,
    }))
  })

  it('a word with a dash and a digit is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'an option is unknown\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a short flag with a line break after it', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['mirror', '-t\nabc'] }, KEYS, () => ({
      ok: true,
      value: VAULT,
    }))
  })

  it('a line joined to a short flag is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the option -t… is unknown\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a key with dashes as the value of a choice', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', '--level', PEM] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a word with dashes given for a choice is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the option --level takes one of 'low', 'high'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a key with dashes as the value of a global number', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--size', PEM, 'mirror'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a word with dashes given for a global is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the global option --size takes a number\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a key with dashes as a numeric argument', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['page', '--', PEM] }, KEYS, () => ({
      ok: true,
      value: VAULT,
    }))
  })

  it('a word with dashes given for an argument is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the argument <number> takes a number\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a key with dashes before the command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: [PEM, 'mirror'] }, KEYS, () => ({
      ok: true,
      value: VAULT,
    }))
  })

  it('a word with dashes before the command is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'no command matches: an option is unknown\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a key with dashes after the name of a group', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['key', PEM] }, KEYS, () => ({
      ok: true,
      value: VAULT,
    }))
  })

  it('a word with dashes after a group is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches the word after 'key'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a key with dashes after a double dash', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--key=abc', '--', PEM] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a word with dashes after a double dash is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches the word after '--'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a key with dashes after a switch with a value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--all=true', '--token', PEM] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a word with dashes after a switch with a value is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the switch --all takes no value\n' }])
  })

  it('exits 2', () => {
    expect(process.state().exitCodes).toStrictEqual([2])
  })
})

describe('two words that are not printed around a word', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['-9abc', 'zzz', PEM] },
      KEYS_WITH_START,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('the first of two words that are not printed is the mistake', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'an option is unknown\n' }])
  })

  it('exits 2', () => {
    expect(process.state().exitCodes).toStrictEqual([2])
  })
})

describe('a word before a word that is not printed', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['zzz', 'mirror', PEM] }, KEYS, () => ({
      ok: true,
      value: VAULT,
    }))
  })

  it('a word before one that is not printed is the mistake', () => {
    expect(terminal.state().output).toMatchObject([{ text: "no command matches 'zzz'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a global after a word that is not printed', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', PEM, '--token', 'abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a global after a word that is not printed is not the mistake', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'an option is unknown\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a declared flag that starts with a digit after the command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', '--2fa=abc'] },
      KEYS_WITH_DIGITS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a declared global that starts with a digit is named', () => {
    expect(terminal.state().output).toMatchObject([{ text: '--2fa is a global option: put it before the command and its options\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a declared flag that starts with a digit as a value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', '--count', '--2fa'] },
      KEYS_WITH_DIGITS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a declared flag that starts with a digit is named as a value', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the option --count takes a number, not '--2fa'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a declared flag that starts with a digit as the value of a global', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--size', '--2fa', 'mirror'] },
      KEYS_WITH_DIGITS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a declared flag that starts with a digit is named as the value of a global', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the global option --size takes a number, not '--2fa'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a declared flag that starts with a digit as a value of a stream command', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['watch', '--limit', '--2fa'] },
      KEYS_WITH_A_STREAM,
      () => ({ ok: true, value: WATCHER }),
    )
  })

  it('a declared flag that starts with a digit is named as a value of a stream command', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the option --limit takes a number, not '--2fa'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a declared flag with one dash as a value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror', '--count', '-un=abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('a declared flag with one dash is named whole as a value', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the option --count takes a number, not '-un'\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an argument too many', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['key', 'set', 'billing', 'abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('an argument too many is counted and not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: "the command 'key set' takes 1 argument, but 2 are given\n" }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('an argument too many with the json switch', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--json', 'key', 'set', 'billing', 'abc'] },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('with the json switch an argument too many is counted and not printed', () => {
    expect(terminal.state().output).toMatchObject([
      {
        text: '{"error":{"kind":"unexpected-arguments","message":"the command \'key set\' takes 1 argument, but 2 are given"}}\n',
      },
    ])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

describe('a mistyped variable', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['mirror'], env: { VAULT_SIZE: 'abc' } },
      KEYS,
      () => ({ ok: true, value: VAULT }),
    )
  })

  it('the value of a mistyped variable is not printed', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the environment variable VAULT_SIZE does not hold a number\n' }])
  })

  it('exits 64', () => {
    expect(process.state().exitCodes).toStrictEqual([64])
  })
})

interface ProbeConfig {
  readonly settings: string
  readonly level: 'low' | 'high'
  readonly color: boolean
}

interface AccountConfig {
  readonly account: string
}

interface Shown<Config> {
  readonly ok: true
  readonly value: Config
}

const SHOW_CONFIG: (answer: Shown<ProbeConfig>) => Shown<ProbeConfig> = structuredClone

const SHOW_ACCOUNT: (answer: Shown<AccountConfig>) => Shown<AccountConfig> = structuredClone

const PROBE_DATA = {
  name: 'probe',
  description: 'Shows its config.',
  globals: {
    settings: { string: { flag: '--settings', description: 'The settings of this run.' } },
    level: { choice: { flag: '--level', description: 'How much to say.', values: { low: {}, high: {} }, default: 'low' as const } },
    color: { switch: { flag: '--color', description: 'Use colours.', negation: '--no-color', default: true as const } },
  },
  commands: { show: { show: { description: 'Shows the config.', input: {} } } },
}

const ACCOUNT_DATA = {
  name: 'probe',
  description: 'Shows its config.',
  globals: { account: { string: { flag: '--account', env: 'PROBE_ACCOUNT', description: 'The account.' } } },
  commands: { show: { show: { description: 'Shows the config.', input: {} } } },
}

describe('a global with only a flag that is given', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--settings', '{"limit":5}', '--level', 'high', 'show'] },
      PROBE_DATA,
      config => ({ ok: true, value: { show: SHOW_CONFIG.bind(undefined, { ok: true, value: config }) } }),
    )
  })

  it('a global with only a flag is read from the flag', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"settings":"{\\"limit\\":5}","level":"high","color":true}\n' }])
  })
})

describe('a global with only a flag that is left out and has a default', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, env: { level: 'high', LEVEL: 'high' }, argv: ['--settings', 'a', 'show'] },
      PROBE_DATA,
      config => ({ ok: true, value: { show: SHOW_CONFIG.bind(undefined, { ok: true, value: config }) } }),
    )
  })

  it('a global with only a flag takes its default when the flag is absent', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"settings":"a","level":"low","color":true}\n' }])
  })
})

describe('the negation of a global switch with only a flag', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--settings', 'a', '--no-color', 'show'] },
      PROBE_DATA,
      config => ({ ok: true, value: { show: SHOW_CONFIG.bind(undefined, { ok: true, value: config }) } }),
    )
  })

  it('a global switch with only a flag is turned off by its negation', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"settings":"a","level":"low","color":false}\n' }])
  })
})

describe('a required global with only a flag that is left out', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, env: { settings: 'a', SETTINGS: 'a' }, argv: ['show'] },
      PROBE_DATA,
      config => ({ ok: true, value: { show: SHOW_CONFIG.bind(undefined, { ok: true, value: config }) } }),
    )
  })

  it('a missing global with only a flag is refused without naming a variable', () => {
    expect(terminal.state().output).toMatchObject([{ text: 'the global option --settings is missing\n' }])
  })
})

describe('a required global with only a flag that is left out, with the json switch', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--json', 'show'] },
      { ...PROBE_DATA, jsonSwitch: { flag: '--json', description: 'Print JSON.' } },
      config => ({ ok: true, value: { show: SHOW_CONFIG.bind(undefined, { ok: true, value: config }) } }),
    )
  })

  it('with the json switch a missing global with only a flag names no variable', () => {
    expect(terminal.state().output).toMatchObject([
      { text: '{"error":{"kind":"missing-global-option","message":"the global option --settings is missing"}}\n' },
    ])
  })
})

describe('a required global with a flag and a variable that is left out', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['show'] }, ACCOUNT_DATA, config => ({
      ok: true,
      value: { show: SHOW_ACCOUNT.bind(undefined, { ok: true, value: config }) },
    }))
  })

  it('a missing global with a flag and a variable names both', () => {
    expect(terminal.state().output).toMatchObject([
      { text: 'the global option --account is missing: pass --account or set PROBE_ACCOUNT\n' },
    ])
  })
})

describe('a global with only a flag that is given an empty value', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli(
      { ...INPUT, argv: ['--settings', '', 'show'] },
      PROBE_DATA,
      config => ({ ok: true, value: { show: SHOW_CONFIG.bind(undefined, { ok: true, value: config }) } }),
    )
  })

  it('an empty value of a global with only a flag reaches the SDK', () => {
    expect(terminal.state().output).toMatchObject([{ text: '{"settings":"","level":"low","color":true}\n' }])
  })
})

const BOTH_DATA = {
  ...ACCOUNT_DATA,
  globals: { settings: PROBE_DATA.globals.settings, account: ACCOUNT_DATA.globals.account },
}

interface BothConfig {
  readonly settings: string
  readonly account: string
}

const SHOW_BOTH: (answer: Shown<BothConfig>) => Shown<BothConfig> = structuredClone

const BOTH_HELP = `Usage: probe [global options] <command> [options]

Shows its config.

Commands:
  show  Shows the config.

Global options:
  --settings <settings>  The settings of this run.
  [--account <account>]  The account. Read from PROBE_ACCOUNT when absent.
  -h, --help             Print this help.
  --version              Print the version.
  --opencli              Print the OpenCLI document.
`

const BOTH_OPENCLI = `{
  "opencli": "0.1",
  "info": {
    "title": "probe",
    "version": "1.2.3"
  },
  "command": {
    "name": "probe",
    "description": "Shows its config.",
    "hidden": false,
    "options": [
      {
        "name": "--settings",
        "aliases": [],
        "description": "The settings of this run.",
        "hidden": false,
        "required": true,
        "arguments": [
          {
            "name": "settings",
            "required": true,
            "acceptedValues": []
          }
        ],
        "metadata": []
      },
      {
        "name": "--account",
        "aliases": [],
        "description": "The account. Read from PROBE_ACCOUNT when absent.",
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
        "name": "show",
        "description": "Shows the config.",
        "hidden": false,
        "options": [],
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
            "code": 130,
            "description": "interrupted"
          },
          {
            "code": 141,
            "description": "broken-pipe"
          },
          {
            "code": 143,
            "description": "terminated"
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
        "code": 64,
        "description": "usage"
      },
      {
        "code": 130,
        "description": "interrupted"
      },
      {
        "code": 141,
        "description": "broken-pipe"
      },
      {
        "code": 143,
        "description": "terminated"
      }
    ],
    "metadata": []
  }
}
`

describe('the OpenCLI document of a CLI with a global that has only a flag', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files: deskFiles, clock } }).runCli(
      { ...INPUT, argv: ['--opencli'], versionFrom: { packageName: 'desk', fromPath: 'desk/dist/cli.js' } },
      BOTH_DATA,
      config => ({ ok: true, value: { show: SHOW_BOTH.bind(undefined, { ok: true, value: config }) } }),
    )
  })

  it('the OpenCLI document requires a required global that has only a flag', () => {
    expect(terminal.state().output).toMatchObject([{ text: BOTH_OPENCLI }])
  })
})

describe('the help of a CLI with a global that has only a flag', () => {
  beforeAll(async () => {
    terminal = createMemoryTerminal(OPEN)
    process = createMemoryOwnProcess(RUNNING)
    await createCliRunner({ ports: { terminal, process, files, clock } }).runCli({ ...INPUT, argv: ['--help'] }, BOTH_DATA, config => ({
      ok: true,
      value: { show: SHOW_BOTH.bind(undefined, { ok: true, value: config }) },
    }))
  })

  it('the help shows a required global that has only a flag without brackets', () => {
    expect(terminal.state().output).toMatchObject([{ text: BOTH_HELP }])
  })
})
