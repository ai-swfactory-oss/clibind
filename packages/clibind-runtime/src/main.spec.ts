import { createMemoryClock } from '@ai-swfactory-oss/clock/memory'
import { createMemoryFiles } from '@ai-swfactory-oss/files/memory'
import type { OwnProcessState } from '@ai-swfactory-oss/process'
import { createMemoryOwnProcess, type MemoryOwnProcess } from '@ai-swfactory-oss/process/memory'
import type { TerminalState } from '@ai-swfactory-oss/terminal'
import { createMemoryTerminal, type MemoryTerminal } from '@ai-swfactory-oss/terminal/memory'
import { assert, beforeAll, describe, expect, it } from 'vitest'

import type { GlobalInputs } from './globals'
import { type CommandArgument, createClibindRuntime, type MainInput } from './main'
import type { Report } from './progress'
import type { TextForm } from './text-form'

const INSTALLED = createMemoryFiles({
  entries: [{ path: 'calls/package.json', kind: 'file', content: btoa('{"name":"calls","version":"1.2.3"}'), executable: false, links: 1 }],
})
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

let terminal: MemoryTerminal
let process: MemoryOwnProcess

const CALLS = {
  argv: [],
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
    account: {
      kind: 'option',
      flag: '--account',
      aliases: [],
      env: ['CALLS_ACCOUNT'],
      type: 'string',
      presence: { kind: 'required' },
    },
  },
  jsonSwitch: { kind: 'absent' },
} satisfies MainInput<GlobalInputs>

interface Account {
  readonly account: string
}

const CALLS_COMMANDS: readonly CommandArgument<Account>[] = [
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
          limit: { kind: 'option', flag: '--limit', aliases: [], env: [], type: 'number', presence: { kind: 'required' } },
          missed: { kind: 'switch', flag: '--missed', aliases: [], default: false, negation: { kind: 'none' } },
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
            aliases: [],
            env: [],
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
]

describe('main', () => {
  describe('a command declaring a string positional, a number option and a switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'list', '42', '--limit', '5', '--missed'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('writes those values with those types to stdout', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"account":"42","limit":5,"missed":true}\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('a switch that is not given', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'list', 'acme', '--limit', '5'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('is false in the result on stdout', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"account":"acme","limit":5,"missed":false}\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('argv calls with the commands calls and calls list declared', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('runs calls with the sdk made from the config', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"account":"acme"}\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('calls get -- -call-1', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'get', '--', '-call-1'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('passes -call-1 as the id', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '"-call-1"\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('a flag of the runtime after a double dash', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'get', '--', '--help'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('is read as a positional', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '"--help"\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('a lines result', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['numbers', 'list'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('is written to stdout as one line per string', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '+15550100\n+15550101\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('an exit-code result', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['numbers', 'release'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('writes nothing', () => {
      expect(terminal.state().output).toStrictEqual([])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('a failure in the json form', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'lost'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('writes its kind, message and other fields under error to stderr', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '{"error":{"kind":"not-found","message":"there is no such call","id":"call-9"}}\n' },
      ])
    })

    it('exits 1', () => {
      expect(process.state().exitCodes).toStrictEqual([1])
    })
  })

  describe('a failure whose kind declares no code', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['numbers', 'lost'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('writes its message to stderr', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: 'the exchange is offline\n' }])
    })

    it('exits 1', () => {
      expect(process.state().exitCodes).toStrictEqual([1])
    })
  })

  describe('a number option given a non-number', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['--account', 'closed', 'calls', 'list', 'acme', '--limit', 'five'] },
        () => ({ ok: false, error: { kind: 'created', message: 'the sdk was created' } }),
        ...CALLS_COMMANDS,
      )
    })

    it('writes the usage message to stderr and creates no sdk', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: "the option --limit takes a number, not 'five'\n" }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('an option given a word outside its choice', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['--account', 'closed', 'calls', 'sort', '--state', 'Open'] },
        () => ({ ok: false, error: { kind: 'created', message: 'the sdk was created' } }),
        ...CALLS_COMMANDS,
      )
    })

    it('writes the usage message to stderr and creates no sdk', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: "the option --state takes one of 'open', 'closed', not 'Open'\n" },
      ])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('an argv that matches no command', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['--account', 'closed', 'numbers', 'delete'] },
        () => ({ ok: false, error: { kind: 'created', message: 'the sdk was created' } }),
        ...CALLS_COMMANDS,
      )
    })

    it('writes a usage error to stderr and creates no sdk', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: "no command matches 'numbers'\n" }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('a createSdk that refuses its config', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['--account', 'closed', 'calls'] },
        config => ({ ok: false, error: { kind: 'bad-account', message: `the account ${config.account} cannot be used` } }),
        ...CALLS_COMMANDS,
      )
    })

    it('writes the message of the refusal to stderr', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: 'the account closed cannot be used\n' }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('an operation whose promise rejects', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'crash'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('writes the fixed defect message to stderr', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: 'the command stopped on an unexpected error\n' }])
    })

    it('exits 1', () => {
      expect(process.state().exitCodes).toStrictEqual([1])
    })
  })

  describe('--version', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['--version', '--account', 'closed'] },
        () => ({ ok: false, error: { kind: 'created', message: 'the sdk was created' } }),
        ...CALLS_COMMANDS,
      )
    })

    it('prints the version to stdout and creates no sdk', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '1.2.3\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })
})

const INPUT_COMMANDS: readonly CommandArgument<Account>[] = [
  command =>
    command(
      {
        words: ['calls', 'sort'],
        input: {
          order: { kind: 'positional', type: { kind: 'choice', values: ['up', 'down'] }, presence: { kind: 'required' } },
          state: {
            kind: 'option',
            flag: '--state',
            aliases: [],
            env: [],
            type: { kind: 'choice', values: ['open', 'closed'] },
            presence: { kind: 'required' },
          },
        },
        output: 'json',
        exits: [],
      },
      (_, input) => {
        const words: readonly ['up' | 'down', 'open' | 'closed'] = [input.order, input.state]
        return Promise.resolve({ ok: true, value: words })
      },
    ),
  command =>
    command(
      {
        words: ['calls', 'search'],
        input: {
          since: { kind: 'option', flag: '--since', aliases: [], env: [], type: 'string', presence: { kind: 'optional' } },
          limit: { kind: 'option', flag: '--limit', aliases: [], env: [], type: 'number', presence: { kind: 'defaulted', value: 20 } },
        },
        output: 'json',
        exits: [],
      },
      (_, input) => Promise.resolve({ ok: true, value: input }),
    ),
  command =>
    command(
      {
        words: ['calls', 'print'],
        input: {
          color: { kind: 'switch', flag: '--color', aliases: [], default: true, negation: { kind: 'flag', flag: '--no-color' } },
          missed: { kind: 'switch', flag: '--missed', aliases: [], default: false, negation: { kind: 'none' } },
        },
        output: 'json',
        exits: [],
      },
      (_, input) => Promise.resolve({ ok: true, value: input }),
    ),
  command =>
    command(
      {
        words: ['calls', 'get'],
        input: {
          id: { kind: 'positional', type: 'string', presence: { kind: 'required' } },
          page: { kind: 'positional', type: 'number', presence: { kind: 'optional' } },
        },
        output: 'json',
        exits: [],
      },
      (_, input) => Promise.resolve({ ok: true, value: input }),
    ),
]

describe('main passes the inputs of a command to its operation', () => {
  describe('a listed word for a positional and an option with a choice', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'sort', 'up', '--state', 'open'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('is passed to the operation', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '["up","open"]\n' }])
    })
  })

  describe('an optional and a defaulted option that are left out', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'search'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('are passed as absent and as the default', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"since":{"kind":"absent"},"limit":20}\n' }])
    })
  })

  describe('an optional option that is given', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'search', '--since', '2026-01-01'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('is passed as given with its value', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stdout', text: '{"since":{"kind":"given","value":"2026-01-01"},"limit":20}\n' },
      ])
    })
  })

  describe('an optional option given the empty string', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'search', '--since', ''] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('is passed as given with the empty string', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"since":{"kind":"given","value":""},"limit":20}\n' }])
    })
  })

  describe('a defaulted option that is given', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'search', '--limit', '5'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('is passed as given', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"since":{"kind":"absent"},"limit":5}\n' }])
    })
  })

  describe('a switch that is not given', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'print'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('holds its default', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"color":true,"missed":false}\n' }])
    })
  })

  describe('a switch that is on by default and whose flag is given', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'print', '--color'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('stays on', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"color":true,"missed":false}\n' }])
    })
  })

  describe('a switch whose negation is given', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'print', '--no-color'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('is off', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"color":false,"missed":false}\n' }])
    })
  })

  describe('a negation after the flag of the switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'print', '--color', '--no-color'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('turns it off', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"color":false,"missed":false}\n' }])
    })
  })

  describe('a flag after the negation of the switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'print', '--no-color', '--color'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('turns it on', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"color":true,"missed":false}\n' }])
    })
  })

  describe('a switch that is off by default and whose flag is given', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'print', '--missed'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('is on', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"color":true,"missed":true}\n' }])
    })
  })

  describe('an optional positional that is left out', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'get', 'call-1'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('is passed as absent', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"id":"call-1","page":{"kind":"absent"}}\n' }])
    })
  })

  describe('an optional positional that is given', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'get', 'call-1', '2'] },
        config => ({ ok: true, value: config }),
        ...INPUT_COMMANDS,
      )
    })

    it('is passed as given with its value', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"id":"call-1","page":{"kind":"given","value":2}}\n' }])
    })
  })
})

const PIN = {
  ...CALLS,
  globals: { pin: { kind: 'environment', env: ['CALLS_PIN'], type: 'number', presence: { kind: 'required' } } },
  jsonSwitch: { kind: 'absent' },
} satisfies MainInput<GlobalInputs>

interface Pin {
  readonly pin: number
}

const PIN_COMMANDS: readonly CommandArgument<Pin>[] = [
  command => command({ words: ['calls'], input: {}, output: 'json', exits: [] }, sdk => Promise.resolve({ ok: true, value: sdk })),
]

describe('main with a setting that is read only from the environment', () => {
  describe('a number environment global given a non-number', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...PIN, argv: ['calls'], env: { CALLS_PIN: 'a-secret' } },
        config => ({ ok: true, value: config }),
        ...PIN_COMMANDS,
      )
    })

    it('writes a message to stderr that does not contain the value', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: 'the environment variable CALLS_PIN does not hold a number\n' },
      ])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('an unknown command with a required global missing', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...PIN, argv: ['numbers'], env: {} },
        config => ({ ok: true, value: config }),
        ...PIN_COMMANDS,
      )
    })

    it('writes a message to stderr that names the command', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: "no command matches 'numbers'\n" }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('a number environment global given a number', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...PIN, argv: ['calls'], env: { CALLS_PIN: '42' } },
        config => ({ ok: true, value: config }),
        ...PIN_COMMANDS,
      )
    })

    it('reaches the sdk as a number', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"pin":42}\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })
})

const TEXT = {
  ...CALLS,
  jsonSwitch: { kind: 'given', value: { flag: '--json', description: 'Print JSON.' } },
} satisfies MainInput<GlobalInputs>

const CALL_LINES: TextForm = {
  kind: 'text',
  each: ['calls'],
  line: [
    { kind: 'field', field: ['id'] },
    { kind: 'text', text: '  ' },
    { kind: 'field', field: ['missed'] },
  ],
}

const TEXT_COMMANDS: readonly CommandArgument<Account>[] = [
  command =>
    command({ words: ['calls', 'endless'], input: {}, output: CALL_LINES, exits: [] }, async () => ({
      ok: true,
      value: await Promise.resolve({ calls: 10n }),
    })),
  command =>
    command({ words: ['calls', 'list'], input: {}, output: CALL_LINES, exits: [] }, async () => ({
      ok: true,
      value: await Promise.resolve({
        calls: [
          { id: 'call-1', missed: true },
          { id: 'call-2', missed: false },
        ],
      }),
    })),
  command =>
    command({ words: ['calls', 'odd'], input: {}, output: CALL_LINES, exits: [] }, async () => ({
      ok: true,
      value: await Promise.resolve({ calls: [{ id: 'call-1' }] }),
    })),
  command =>
    command({ words: ['calls', 'lost'], input: {}, output: CALL_LINES, exits: [] }, async () => ({
      ok: false,
      error: await Promise.resolve({ kind: 'not-found', message: 'there is no such call' }),
    })),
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
  (_, stream) =>
    stream({ words: ['numbers', 'follow'], input: {}, output: 'line-stream', exits: [] }, async function* () {
      await Promise.resolve()
      yield { ok: true, value: '+15550100' }
      yield { ok: true, value: '+15550101' }
    }),
]

const TOPIC_COMMANDS: readonly CommandArgument<Account>[] = [
  command =>
    command(
      {
        words: ['notes'],
        input: { topic: { kind: 'option', flag: '--topic', aliases: [], env: [], type: 'string', presence: { kind: 'optional' } } },
        output: 'json',
        exits: [],
      },
      (_, input) => Promise.resolve({ ok: true, value: input.topic }),
    ),
  command =>
    command(
      {
        words: [],
        input: { topic: { kind: 'option', flag: '--topic', aliases: [], env: [], type: 'string', presence: { kind: 'optional' } } },
        output: 'json',
        exits: [],
      },
      (_, input) => Promise.resolve({ ok: true, value: input.topic }),
    ),
]

describe('main with a text form and the json switch', () => {
  describe('a text form', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'list'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('a text form prints one line for each item of its list', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: 'call-1  true\ncall-2  false\n' }])
    })
  })

  describe('a text form of a result with other fields', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'odd'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('says so on stderr', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: 'the text result does not have the fields of its lines\n' }])
    })

    it('exits 1', () => {
      expect(process.state().exitCodes).toStrictEqual([1])
    })
  })

  describe('a text form with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'list', '--json'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('with the json switch a text result is one line of JSON', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stdout', text: '{"calls":[{"id":"call-1","missed":true},{"id":"call-2","missed":false}]}\n' },
      ])
    })

    it('exits 0 with the json switch', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('a lines result with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['--json', 'numbers', 'list'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('with the json switch a lines result is one line of JSON', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '["+15550100","+15550101"]\n' }])
    })
  })

  describe('an exit-code result with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['numbers', 'release', '--json'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('writes nothing with the json switch', () => {
      expect(terminal.state().output).toStrictEqual([])
    })
  })

  describe('a failure of a text command', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'lost'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('writes the message of the failure to stderr', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: 'there is no such call\n' }])
    })
  })

  describe('a failure of a text command with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'lost', '--json'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('with the json switch a failure of a text command is JSON on stderr', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '{"error":{"kind":"not-found","message":"there is no such call"}}\n' },
      ])
    })
  })

  describe('a line stream with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['numbers', 'follow', '--json'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('with the json switch each item of a line stream is one line of JSON', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stdout', text: '"+15550100"\n' },
        { stream: 'stdout', text: '"+15550101"\n' },
      ])
    })
  })
})

describe('main with a usage error and the json switch', () => {
  describe('an unknown option with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['--json', 'calls', 'list', '--all'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('with the json switch an unknown option is JSON on stderr with its kind and message', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '{"error":{"kind":"unknown-option","message":"the option --all is unknown"}}\n' },
      ])
    })

    it('with the json switch an unknown option exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('the json switch after the words of a command with a missing argument', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'get', '--json'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('with the json switch after the command words a missing argument is JSON on stderr', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '{"error":{"kind":"missing-argument","message":"the argument <id> is missing"}}\n' },
      ])
    })
  })

  describe('the json switch with a value before the command words', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['--json=1', 'calls', 'list'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('the json switch with a value before the command words is refused naming the switch', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: 'the global switch --json takes no value\n' }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('the json switch with a value after the command words', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'list', '--json=1'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('the json switch with a value after the command words is refused naming the switch', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: 'the global switch --json takes no value\n' }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('the json switch with a value and no command words', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['--json=1'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('the json switch with a value and no command words is refused naming the switch', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: 'the global switch --json takes no value\n' }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('an unknown command with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['numbers', 'delete', '--json'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('with the json switch an unknown command is JSON on stderr', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '{"error":{"kind":"unknown-command","message":"no command matches \'numbers\'"}}\n' },
      ])
    })
  })

  describe('no command with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['--json'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('with the json switch an argv with no command is JSON on stderr', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '{"error":{"kind":"missing-command","message":"no command is given"}}\n' },
      ])
    })

    it('with the json switch an argv with no command exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('a missing global option with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'list', '--json'], env: {} },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('with the json switch a missing global option is JSON on stderr', () => {
      expect(terminal.state().output).toStrictEqual([
        {
          stream: 'stderr',
          text: '{"error":{"kind":"missing-global-option","message":"the global option --account is missing: pass --account or set CALLS_ACCOUNT"}}\n',
        },
      ])
    })
  })

  describe('a config the sdk refuses with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'list', '--json'] },
        () => ({ ok: false, error: { kind: 'bad-account', message: 'the account cannot be used', token: 'secret' } }),
        ...TEXT_COMMANDS,
      )
    })

    it('with the json switch a config the sdk refuses is JSON with the kind of the sdk', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '{"error":{"kind":"bad-account","message":"the account cannot be used"}}\n' },
      ])
    })
  })

  describe('an operation that rejects with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'crash', '--json'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('with the json switch an operation that rejects is JSON with the kind defect', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '{"error":{"kind":"defect","message":"the command stopped on an unexpected error"}}\n' },
      ])
    })

    it('with the json switch an operation that rejects exits 1', () => {
      expect(process.state().exitCodes).toStrictEqual([1])
    })
  })

  describe('a result that is not JSON with the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'endless', '--json'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('with the json switch a result that is not JSON is JSON with the kind not-json', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '{"error":{"kind":"not-json","message":"the result cannot be written as JSON"}}\n' },
      ])
    })
  })

  describe('the json switch after a double dash', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...TEXT, argv: ['calls', 'list', '--', '--json'] },
        config => ({ ok: true, value: config }),
        ...TEXT_COMMANDS,
      )
    })

    it('the json switch after a double dash leaves usage errors as text', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: "the command 'calls list' takes no arguments, but 1 is given\n" },
      ])
    })
  })
})

const CHECK_COMMANDS: readonly CommandArgument<Account>[] = [
  command =>
    command({ words: ['calls', 'open'], input: {}, output: 'exit-code', exits: [] }, async () => ({
      ok: true,
      value: await Promise.resolve(false),
    })),
]

describe('main with an exit-code command', () => {
  describe('an exit-code result that is false', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'open'] },
        config => ({ ok: true, value: config }),
        ...CHECK_COMMANDS,
      )
    })

    it('an exit-code command that returns false exits 1', () => {
      expect(process.state().exitCodes).toStrictEqual([1])
    })

    it('writes nothing for false', () => {
      expect(terminal.state().output).toStrictEqual([])
    })
  })
})

interface Reporting {
  readonly report: Report
}

const STREAM_COMMANDS: readonly CommandArgument<Reporting>[] = [
  command =>
    command({ words: ['calls', 'count'], input: {}, output: 'json', exits: [] }, async ({ report }) => {
      report('reading page 1')
      await Promise.resolve()
      report('reading page 2')
      return { ok: true, value: 2 }
    }),
  command =>
    command({ words: ['calls', 'lost'], input: {}, output: 'lines', exits: [] }, async ({ report }) => {
      report('reading page 1')
      await Promise.resolve()
      return { ok: false, error: { kind: 'not-found', message: 'there is no such call' } }
    }),
  (_, stream) =>
    stream({ words: ['calls', 'follow'], input: {}, output: 'line-stream', exits: [] }, async function* () {
      await Promise.resolve()
      yield { ok: true, value: 'one' }
      yield { ok: true, value: 'two' }
      yield { ok: true, value: 'three' }
    }),
  (_, stream) =>
    stream({ words: ['calls', 'watch'], input: {}, output: 'line-stream', exits: [] }, async function* ({ report }) {
      await Promise.resolve()
      report('reading one')
      yield { ok: true, value: 'one' }
      report('reading two')
      yield { ok: true, value: 'two' }
      report('reading three')
      yield { ok: true, value: 'three' }
    }),
  (_, stream) =>
    stream({ words: ['calls', 'break'], input: {}, output: 'line-stream', exits: [] }, async function* () {
      await Promise.resolve()
      yield { ok: true, value: 'one' }
      yield { ok: true, value: 'two' }
      yield { ok: false, error: { kind: 'offline', message: 'the exchange is offline' } }
      yield { ok: true, value: 'three' }
    }),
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
]

describe('main with progress and streams', () => {
  describe('a command that reports messages and returns a result', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'count'] },
        (_, report) => ({ ok: true, value: { report } }),
        ...STREAM_COMMANDS,
      )
    })

    it('writes the messages to stderr in their order and only the result to stdout', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: 'reading page 1\n' },
        { stream: 'stderr', text: 'reading page 2\n' },
        { stream: 'stdout', text: '2\n' },
      ])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('a command that reports a message and then fails', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'lost'] },
        (_, report) => ({ ok: true, value: { report } }),
        ...STREAM_COMMANDS,
      )
    })

    it('writes the reported message before the failure message', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: 'reading page 1\n' },
        { stream: 'stderr', text: 'there is no such call\n' },
      ])
    })

    it('exits 1', () => {
      expect(process.state().exitCodes).toStrictEqual([1])
    })
  })

  describe('a line stream', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'follow'] },
        (_, report) => ({ ok: true, value: { report } }),
        ...STREAM_COMMANDS,
      )
    })

    it('writes each item as one line on stdout', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stdout', text: 'one\n' },
        { stream: 'stdout', text: 'two\n' },
        { stream: 'stdout', text: 'three\n' },
      ])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('a line stream that reports before each item', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'watch'] },
        (_, report) => ({ ok: true, value: { report } }),
        ...STREAM_COMMANDS,
      )
    })

    it('writes each item before the next one is read', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: 'reading one\n' },
        { stream: 'stdout', text: 'one\n' },
        { stream: 'stderr', text: 'reading two\n' },
        { stream: 'stdout', text: 'two\n' },
        { stream: 'stderr', text: 'reading three\n' },
        { stream: 'stdout', text: 'three\n' },
      ])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('a stream that fails part way', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'break'] },
        (_, report) => ({ ok: true, value: { report } }),
        ...STREAM_COMMANDS,
      )
    })

    it('keeps its first items on stdout and writes the failure message to stderr', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stdout', text: 'one\n' },
        { stream: 'stdout', text: 'two\n' },
        { stream: 'stderr', text: 'the exchange is offline\n' },
      ])
    })

    it('exits 1', () => {
      expect(process.state().exitCodes).toStrictEqual([1])
    })
  })

  describe('a stream with no items', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'none'] },
        (_, report) => ({ ok: true, value: { report } }),
        ...STREAM_COMMANDS,
      )
    })

    it('writes nothing', () => {
      expect(terminal.state().output).toStrictEqual([])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('a json stream', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'export'] },
        (_, report) => ({ ok: true, value: { report } }),
        ...STREAM_COMMANDS,
      )
    })

    it('writes each item as one line of JSON', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stdout', text: '{"id":"call-1"}\n' },
        { stream: 'stdout', text: '{"id":"call-2"}\n' },
      ])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })
})

describe('main with a closed stdout', () => {
  describe('a result written to a closed stdout', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal({ ...OPEN, closed: ['stdout'] })
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('writes nothing', () => {
      expect(terminal.state().output).toStrictEqual([])
    })

    it('exits 141', () => {
      expect(process.state().exitCodes).toStrictEqual([141])
    })
  })

  describe('a stream written to a closed stdout', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal({ ...OPEN, closed: ['stdout'] })
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'follow'] },
        (_, report) => ({ ok: true, value: { report } }),
        ...STREAM_COMMANDS,
      )
    })

    it('writes nothing', () => {
      expect(terminal.state().output).toStrictEqual([])
    })

    it('exits 141', () => {
      expect(process.state().exitCodes).toStrictEqual([141])
    })
  })

  describe('a stream that reports before each item, with stdout closed', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal({ ...OPEN, closed: ['stdout'] })
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'watch'] },
        (_, report) => ({ ok: true, value: { report } }),
        ...STREAM_COMMANDS,
      )
    })

    it('is not read after its first item', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: 'reading one\n' }])
    })

    it('exits 141', () => {
      expect(process.state().exitCodes).toStrictEqual([141])
    })
  })
})

describe('main with a closed stderr', () => {
  describe('a failure with stderr closed', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal({ ...OPEN, closed: ['stderr'] })
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['numbers', 'lost'] },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('writes nothing', () => {
      expect(terminal.state().output).toStrictEqual([])
    })

    it('exits 1', () => {
      expect(process.state().exitCodes).toStrictEqual([1])
    })
  })

  describe('messages reported to a closed stderr', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal({ ...OPEN, closed: ['stderr'] })
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'count'] },
        (_, report) => ({ ok: true, value: { report } }),
        ...STREAM_COMMANDS,
      )
    })

    it('leave the result on stdout', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '2\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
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

const NOTES: MainInput<Readonly<Record<string, never>>> = {
  argv: [],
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
                  aliases: [],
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
  jsonSwitch: { kind: 'absent' },
}

const NOTES_COMMANDS: readonly CommandArgument<object>[] = [
  command =>
    command(
      {
        words: ['notes', 'add'],
        input: { text: { kind: 'option', flag: '--text', aliases: [], env: [], type: 'string', presence: { kind: 'required' } } },
        output: 'json',
        exits: [],
      },
      (_, input) => Promise.resolve({ ok: true, value: input.text }),
    ),
]

describe('main with a group of commands', () => {
  describe('an argv with no words', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, argv: [] },
        config => ({ ok: true, value: config }),
        ...NOTES_COMMANDS,
      )
    })

    it('writes the help of the cli to stderr', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: ROOT_HELP }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('an argv with only a group', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, argv: ['notes'] },
        config => ({ ok: true, value: config }),
        ...NOTES_COMMANDS,
      )
    })

    it('writes the help of the group to stderr', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: GROUP_HELP }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('a word that matches nothing in a group', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, argv: ['notes', 'remove'] },
        config => ({ ok: true, value: config }),
        ...NOTES_COMMANDS,
      )
    })

    it('writes a usage error to stderr that names it', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: "no command matches 'notes remove'\n" }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe.each(['--help', '-h'])('%s right after an option that takes a value', word => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, argv: ['notes', 'add', '--text', word] },
        config => ({ ok: true, value: config }),
        ...NOTES_COMMANDS,
      )
    })

    it('is read as that value', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: `"${word}"\n` }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })
})

describe('main with no version to print', () => {
  describe('--opencli with no version to print', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['--opencli'], versionFrom: { packageName: 'calls', fromPath: 'elsewhere/dist/cli.js' } },
        () => ({ ok: false, error: { kind: 'created', message: 'the sdk was created' } }),
      )
    })

    it('writes a message to stderr and creates no sdk', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: "the cli's own package.json has no version\n" }])
    })

    it('exits 1', () => {
      expect(process.state().exitCodes).toStrictEqual([1])
    })
  })
})

const COPIED = createMemoryFiles({
  entries: [
    { path: 'calls/dist/package.json', kind: 'file', content: btoa('{"name":"calls"}'), executable: false, links: 1 },
    { path: 'calls/package.json', kind: 'file', content: btoa('{"name":"calls","version":"1.2.3"}'), executable: false, links: 1 },
  ],
})
assert(COPIED.kind === 'files', 'the initial tree is refused')

const CALLS_DOCUMENT = `{
  "opencli": "0.1",
  "info": {
    "title": "calls",
    "version": "1.2.3"
  },
  "command": {
    "name": "calls",
    "description": "Reads calls.",
    "hidden": false,
    "options": [],
    "arguments": [],
    "commands": [],
    "exitCodes": [],
    "metadata": []
  }
}
`

describe('main with a manifest that was copied without its version', () => {
  describe('--version with a manifest without a version below', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files: COPIED.files, clock } }).main(
        { ...CALLS, argv: ['--version'], versionFrom: { packageName: 'calls', fromPath: 'calls/dist/cli.js' } },
        () => ({ ok: false, error: { kind: 'created', message: 'the sdk was created' } }),
      )
    })

    it('--version prints the version above a manifest that has none', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '1.2.3\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('--opencli with a manifest without a version below', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files: COPIED.files, clock } }).main(
        { ...CALLS, argv: ['--opencli'], versionFrom: { packageName: 'calls', fromPath: 'calls/dist/cli.js' } },
        () => ({ ok: false, error: { kind: 'created', message: 'the sdk was created' } }),
      )
    })

    it('--opencli holds the version above a manifest that has none', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: CALLS_DOCUMENT }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })
})

const ADD_HELP = `Usage: notes notes add [options]

Adds a note.

Options:
  --text <text>  The note.

Global options:
  -h, --help  Print this help.
  --version   Print the version.
  --opencli   Print the OpenCLI document.
`

const MOVE_COMMANDS: readonly CommandArgument<Account>[] = [
  command =>
    command(
      {
        words: ['calls', 'move'],
        input: { to: { kind: 'option', flag: '--account', aliases: [], env: [], type: 'string', presence: { kind: 'required' } } },
        output: 'json',
        exits: [],
      },
      (sdk, input) => Promise.resolve({ ok: true, value: { from: sdk.account, to: input.to } }),
    ),
]

describe('main reads global options only before the command', () => {
  describe('a flag that is both global and of the command', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['--account', 'north', 'calls', 'move', '--account', 'south'] },
        config => ({ ok: true, value: config }),
        ...MOVE_COMMANDS,
      )
    })

    it('a flag before the command words fills the global option and the same flag after them fills the option of the command', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '{"from":"north","to":"south"}\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('a global option after the command words, missing from the environment', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...CALLS, argv: ['calls', 'get', 'call-1', '--account', 'north'], env: {} },
        config => ({ ok: true, value: config }),
        ...CALLS_COMMANDS,
      )
    })

    it('a global option after the command words writes a message that says where to put it', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '--account is a global option: put it before the command and its options\n' },
      ])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('a global option between the words of a command', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, argv: ['notes', '--account', 'north', 'add', '--text', 'hello'], globals: CALLS.globals },
        config => ({ ok: true, value: config }),
        ...NOTES_COMMANDS,
      )
    })

    it('a global option between the words of a command writes the same message', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '--account is a global option: put it before the command and its options\n' },
      ])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('--help after the command words', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, argv: ['notes', 'add', '--text', 'hello', '--help'] },
        config => ({ ok: true, value: config }),
        ...NOTES_COMMANDS,
      )
    })

    it('--help after the command words prints the help of that command', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: ADD_HELP }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })
})

const ROOT_COMMANDS: readonly CommandArgument<Account>[] = [
  command =>
    command(
      {
        words: ['notes', 'add'],
        input: { text: { kind: 'option', flag: '--text', aliases: [], env: [], type: 'string', presence: { kind: 'required' } } },
        output: 'json',
        exits: [],
      },
      (_, input) => Promise.resolve({ ok: true, value: input.text }),
    ),
  command =>
    command(
      {
        words: [],
        input: {
          topic: { kind: 'option', flag: '--topic', aliases: [], env: ['NOTES_TOPIC'], type: 'string', presence: { kind: 'optional' } },
        },
        output: 'json',
        exits: [],
      },
      (sdk, input) => Promise.resolve({ ok: true, value: { account: sdk.account, topic: input.topic } }),
    ),
]

const WITH_TOPIC = {
  ...NOTES,
  env: { CALLS_ACCOUNT: 'acme' },
  globals: CALLS.globals,
  opencli: {
    ...NOTES.opencli,
    command: {
      ...NOTES.opencli.command,
      options: [
        {
          name: '--topic',
          aliases: [],
          description: 'What to talk about.',
          hidden: false,
          required: false,
          arguments: [{ name: 'topic', required: true, acceptedValues: [] }],
          metadata: [{ name: 'root-command', value: true }],
        },
        {
          name: '--account',
          aliases: [],
          description: 'The account.',
          hidden: false,
          required: false,
          arguments: [{ name: 'account', required: true, acceptedValues: [] }],
          metadata: [],
        },
      ],
    },
  },
} satisfies MainInput<GlobalInputs>

describe('main with a command that has no words', () => {
  describe('an option of the root command before another command', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...WITH_TOPIC, argv: ['--topic', 'x', 'notes', 'add', '--yes'] },
        config => ({ ok: true, value: config }),
        ...TOPIC_COMMANDS,
      )
    })

    it('an option of the root command before another command is refused naming the option', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: "--topic is given before 'notes add': put the command first, then its own options\n" },
      ])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('an option of the root command that the OpenCLI document leaves out', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, env: { CALLS_ACCOUNT: 'acme' }, globals: CALLS.globals, argv: ['--topic', 'x', 'zzz'] },
        config => ({ ok: true, value: config }),
        ...TOPIC_COMMANDS,
      )
    })

    it('an option that the OpenCLI document leaves out is named without its value', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: "no command matches '--topic'\n" }])
    })
  })

  describe('an option of the root command before another command with no flag of its own', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...WITH_TOPIC, argv: ['--topic', 'x', 'notes', 'add'] },
        config => ({ ok: true, value: config }),
        ...TOPIC_COMMANDS,
      )
    })

    it('an option of the root command before another command with no flag says the same', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: "--topic is given before 'notes add': put the command first, then its own options\n" },
      ])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('an unknown flag before a word', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...WITH_TOPIC, argv: ['--topic', 'notes', '--yes', 'add'] },
        config => ({ ok: true, value: config }),
        ...TOPIC_COMMANDS,
      )
    })

    it('an unknown flag before a word is refused naming the flag', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: 'the option --yes is unknown\n' }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('a global option after an option of the root command', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...WITH_TOPIC, argv: ['--topic', 'x', '--account', 'acme', 'notes', 'add'] },
        config => ({ ok: true, value: config }),
        ...TOPIC_COMMANDS,
      )
    })

    it('a global option after an option of the root command is refused naming the global option', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '--account is a global option: put it before the command and its options\n' },
      ])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('an argv with no command words', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, globals: CALLS.globals, argv: ['--account', 'acme', '--topic', 'notes'] },
        config => ({ ok: true, value: config }),
        ...ROOT_COMMANDS,
      )
    })

    it('an argv with no command words runs the root command with its option and a global option', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stdout', text: '{"account":"acme","topic":{"kind":"given","value":"notes"}}\n' },
      ])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('an option of the root command that is given by its variable', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, globals: CALLS.globals, argv: ['--account', 'acme'], env: { NOTES_TOPIC: 'music' } },
        config => ({ ok: true, value: config }),
        ...ROOT_COMMANDS,
      )
    })

    it('an option of the root command that is absent is read from its variable', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stdout', text: '{"account":"acme","topic":{"kind":"given","value":"music"}}\n' },
      ])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })

  describe('a word that matches no command, with a root command', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, globals: CALLS.globals, argv: ['--account', 'acme', 'nots', '--topic', 'x'] },
        config => ({ ok: true, value: config }),
        ...ROOT_COMMANDS,
      )
    })

    it('a word that matches no command writes that no command matches and does not call the root command', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: "no command matches 'nots'\n" }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('a word that matches no command, with a root command and the json switch', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        {
          ...NOTES,
          globals: CALLS.globals,
          jsonSwitch: { kind: 'given', value: { flag: '--json', description: 'Print JSON.' } },
          opencli: {
            ...NOTES.opencli,
            command: {
              ...NOTES.opencli.command,
              options: [
                ...NOTES.opencli.command.options,
                { name: '--json', aliases: [], description: 'Print JSON.', hidden: false, required: false, arguments: [], metadata: [] },
              ],
            },
          },
          argv: ['--account', 'acme', 'nots', '--json'],
        },
        config => ({ ok: true, value: config }),
        ...ROOT_COMMANDS,
      )
    })

    it('a word that matches no command is a json error with the switch and does not call the root command', () => {
      expect(terminal.state().output).toStrictEqual([
        { stream: 'stderr', text: '{"error":{"kind":"unknown-command","message":"no command matches \'nots\'"}}\n' },
      ])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('a word after an option of the root command', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...WITH_TOPIC, argv: ['--account', 'acme', '--topic', 'x', 'nots'] },
        config => ({ ok: true, value: config }),
        ...TOPIC_COMMANDS,
      )
    })

    it('a word after an option of the root command writes that no command matches', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: "no command matches 'nots'\n" }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('an unknown flag with no command words', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, globals: CALLS.globals, argv: ['--account', 'acme', '--bogus'] },
        config => ({ ok: true, value: config }),
        ...ROOT_COMMANDS,
      )
    })

    it('an unknown flag with no command words is refused naming the flag', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: 'the option --bogus is unknown\n' }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('the words of a group, with a root command', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, globals: CALLS.globals, argv: ['--account', 'acme', 'notes'] },
        config => ({ ok: true, value: config }),
        ...ROOT_COMMANDS,
      )
    })

    it('the words of a group print its help and do not call the root command', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stderr', text: GROUP_HELP }])
    })

    it('exits 64', () => {
      expect(process.state().exitCodes).toStrictEqual([64])
    })
  })

  describe('the words of a command, with a root command', () => {
    beforeAll(async () => {
      terminal = createMemoryTerminal(OPEN)
      process = createMemoryOwnProcess(RUNNING)
      await createClibindRuntime({ ports: { terminal, process, files, clock } }).main(
        { ...NOTES, globals: CALLS.globals, argv: ['--account', 'acme', 'notes', 'add', '--text', 'hello'] },
        config => ({ ok: true, value: config }),
        ...ROOT_COMMANDS,
      )
    })

    it('the words of a command run that command and not the root command', () => {
      expect(terminal.state().output).toStrictEqual([{ stream: 'stdout', text: '"hello"\n' }])
    })

    it('exits 0', () => {
      expect(process.state().exitCodes).toStrictEqual([0])
    })
  })
})
