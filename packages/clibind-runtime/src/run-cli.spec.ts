import type { Duration } from '@ai-swfactory-oss/clock'
import { createMemoryClock } from '@ai-swfactory-oss/clock/memory'
import { createMemoryFiles } from '@ai-swfactory-oss/files/memory'
import type { OwnProcessState } from '@ai-swfactory-oss/process'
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

const clock = createMemoryClock({ now: 0, monotonic: 0 })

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
  141  broken-pipe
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
  141  broken-pipe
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
  141  broken-pipe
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

const time = createMemoryClock({ now: 0, monotonic: 0 })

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

const counted = createMemoryClock({ now: 0, monotonic: 0 })

const COUNTED_DESK: Desk = { ...DESK, session: { end: Reflect.apply.bind(Reflect, counted.wait, undefined, [durationOf('1000')]) } }

const patient = createMemoryClock({ now: 0, monotonic: 0 })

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
    expect(counted.state()).toStrictEqual({ now: 1000, monotonic: 1000 })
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
