import type { BindingJson, OperationJson } from '@ai-swfactory-oss/clibind-sdk'
import type { Clock } from '@ai-swfactory-oss/clock'
import { createMemoryClock } from '@ai-swfactory-oss/clock/memory'
import type { TerminalStream, TerminalWrite } from '@ai-swfactory-oss/terminal'
import { createMemoryTerminal } from '@ai-swfactory-oss/terminal/memory'
import { describe, expect, it } from 'vitest'

import { createClibindRuntime, type Env, type SdkConfig } from './main'
import type { OwnVersion } from './own-version'

const CALLS_BINDING: BindingJson = {
  globals: [{ flag: '--account', env: 'CALLS_ACCOUNT', field: 'account', type: 'string' }],
  operations: [
    {
      operation: ['calls', 'list'],
      command: ['calls', 'list'],
      input: [
        { kind: 'positional', field: 'account', type: 'string' },
        { kind: 'option', flag: '--since', field: 'since', type: 'string' },
        { kind: 'option', flag: '--limit', field: 'limit', type: 'number' },
        { kind: 'switch', flag: '--missed', field: 'missed' },
      ],
      output: { parser: 'json' },
    },
    {
      operation: ['calls', 'get'],
      command: ['calls', 'get'],
      input: [{ kind: 'positional', field: 'id', type: 'string' }],
      output: { parser: 'json' },
    },
    {
      operation: ['numbers', 'list'],
      command: ['numbers', 'list'],
      input: [],
      output: { parser: 'lines' },
    },
    {
      operation: ['numbers', 'release'],
      command: ['numbers', 'release'],
      input: [{ kind: 'positional', field: 'number', type: 'string' }],
      output: { parser: 'exit-code' },
    },
  ],
}

const bindingWith = (operations: readonly OperationJson[]): BindingJson => ({ globals: CALLS_BINDING.globals, operations })

interface LoggedCall {
  readonly id: string
  readonly at: string
  readonly missed: boolean
}

interface Call extends LoggedCall {
  readonly account: string
}

interface CallsPorts {
  readonly clock: Clock
}

interface CallsSdk {
  readonly calls: {
    readonly list: (data: {
      readonly account: string
      readonly since: string
      readonly limit: number
      readonly missed: boolean
    }) => Promise<readonly Call[]>
    readonly get: (data: { readonly id: string }) => Promise<Call>
  }
  readonly numbers: {
    readonly list: () => Promise<readonly string[]>
    readonly release: (data: { readonly number: string }) => Promise<void>
  }
}

const KNOWN_CALL: LoggedCall = { id: 'call-1', at: '2026-11-01T09:00:00Z', missed: false }

const CALL_LOG: readonly LoggedCall[] = [
  KNOWN_CALL,
  { id: 'call-2', at: '2026-11-02T09:00:00Z', missed: true },
  { id: 'call-3', at: '2026-11-03T09:00:00Z', missed: true },
]

const NUMBERS: readonly string[] = ['+15550100', '+15550101']

const accountOf = (config: SdkConfig): string => {
  const account = config.account
  if (typeof account !== 'string') throw new Error('the calls sdk config has no account')
  return account
}

const createCallsSdk = (config: SdkConfig, options: { readonly ports: CallsPorts }): CallsSdk => {
  const account = accountOf(config)
  const { clock } = options.ports
  return {
    calls: {
      list: data =>
        Promise.resolve(
          CALL_LOG.filter(call => (!data.missed || call.missed) && call.at >= data.since)
            .slice(0, data.limit)
            .map(call => ({ ...call, account: data.account })),
        ),
      get: data => {
        const call = CALL_LOG.find(logged => logged.id === data.id)
        return call === undefined ? Promise.reject(new Error(`no call '${data.id}'`)) : Promise.resolve({ ...call, account })
      },
    },
    numbers: {
      list: () => Promise.resolve(NUMBERS),
      release: () => clock.wait(0),
    },
  }
}

const CALLS_OPENCLI = {
  opencli: '0.1',
  info: { title: 'acme-calls' },
  command: { name: 'acme-calls', options: [], arguments: [], commands: [], exitCodes: [{ code: 0, description: 'success' }] },
}

const CALLS_VERSION: OwnVersion = { kind: 'found', version: '1.2.3' }

interface CallsRun {
  readonly exitCode: number
  readonly output: readonly TerminalWrite[]
  readonly configs: readonly SdkConfig[]
}

interface CallsMain {
  readonly binding: unknown
  readonly opencli: unknown
  readonly version: OwnVersion
  readonly argv: readonly string[]
  readonly env: Env
  readonly closed: readonly TerminalStream[]
}

const runMain = async (input: CallsMain): Promise<CallsRun> => {
  const terminal = createMemoryTerminal({ input: '', output: [], closed: input.closed })
  const clock = createMemoryClock({ now: 0 })
  const configs: SdkConfig[] = []
  const exitCode = await createClibindRuntime({ ports: { terminal } }).main({
    binding: input.binding,
    opencli: input.opencli,
    version: input.version,
    argv: input.argv,
    env: input.env,
    createSdk: config => {
      configs.push(config)
      return createCallsSdk(config, { ports: { clock } })
    },
  })
  return { exitCode, output: terminal.state().output, configs }
}

const runCalls = (binding: unknown, argv: readonly string[], env: Env, closed: readonly TerminalStream[]): Promise<CallsRun> =>
  runMain({ binding, opencli: CALLS_OPENCLI, version: CALLS_VERSION, argv, env, closed })

const runOpenCli = (opencli: unknown, version: OwnVersion): Promise<CallsRun> =>
  runMain({ binding: CALLS_BINDING, opencli, version, argv: ['--opencli'], env: { CALLS_ACCOUNT: 'acme' }, closed: [] })

describe('a broken pipe exits 141', () => {
  it('a broken pipe exits with 141', async () => {
    const run = await runCalls(CALLS_BINDING, ['calls', 'get', KNOWN_CALL.id], { CALLS_ACCOUNT: 'acme' }, ['stdout'])

    expect({ exitCode: run.exitCode, output: run.output }).toEqual({ exitCode: 141, output: [] })
  })
})

describe('a global option of the wrong type is a usage error', () => {
  it('a number global option whose value is not a number writes a usage error to stderr, exits 64 and never calls createSdk', async () => {
    const binding = {
      ...CALLS_BINDING,
      globals: [...CALLS_BINDING.globals, { flag: '--timeout', env: 'CALLS_TIMEOUT', field: 'timeout', type: 'number' }],
    }

    const run = await runCalls(binding, ['numbers', 'list'], { CALLS_ACCOUNT: 'acme', CALLS_TIMEOUT: 'soon' }, [])

    expect(run).toEqual({
      exitCode: 64,
      output: [{ stream: 'stderr', text: "the global option --timeout takes a number, not 'soon'\n" }],
      configs: [],
    })
  })
})

describe('a json result is written as json text', () => {
  it("main writes a json operation's result to stdout as one line of JSON text", async () => {
    const run = await runCalls(CALLS_BINDING, ['calls', 'get', KNOWN_CALL.id], { CALLS_ACCOUNT: 'acme' }, [])

    expect({ exitCode: run.exitCode, output: run.output }).toEqual({
      exitCode: 0,
      output: [{ stream: 'stdout', text: '{"id":"call-1","at":"2026-11-01T09:00:00Z","missed":false,"account":"acme"}\n' }],
    })
  })
})

describe('a lines result is written one line per string', () => {
  it("main writes a lines operation's result to stdout as one line per string", async () => {
    const run = await runCalls(CALLS_BINDING, ['numbers', 'list'], { CALLS_ACCOUNT: 'acme' }, [])

    expect({ exitCode: run.exitCode, output: run.output }).toEqual({
      exitCode: 0,
      output: [{ stream: 'stdout', text: '+15550100\n+15550101\n' }],
    })
  })
})

describe('a lines result that is not strings fails', () => {
  it('a lines operation whose result is not a list of strings writes to stderr and exits 1', async () => {
    const binding = bindingWith([
      {
        operation: ['calls', 'get'],
        command: ['calls', 'get'],
        input: [{ kind: 'positional', field: 'id', type: 'string' }],
        output: { parser: 'lines' },
      },
    ])

    const run = await runCalls(binding, ['calls', 'get', KNOWN_CALL.id], { CALLS_ACCOUNT: 'acme' }, [])

    expect({ exitCode: run.exitCode, output: run.output }).toEqual({
      exitCode: 1,
      output: [{ stream: 'stderr', text: 'the lines result is not a list of strings\n' }],
    })
  })
})

describe('a missing global option is a usage error', () => {
  it("a missing global option writes a usage error to the terminal's stderr, returns exit code 64 and never calls createSdk", async () => {
    const run = await runCalls(CALLS_BINDING, ['numbers', 'release', '+15550100'], {}, [])

    expect(run).toEqual({
      exitCode: 64,
      output: [{ stream: 'stderr', text: 'the global option --account is missing: pass --account or set CALLS_ACCOUNT\n' }],
      configs: [],
    })
  })
})

describe('a porcelain-v2 output is not supported', () => {
  it('a porcelain-v2 operation writes an unsupported-output message to stderr, exits 1 and never calls createSdk', async () => {
    const binding = bindingWith([
      { operation: ['numbers', 'list'], command: ['numbers', 'list'], input: [], output: { parser: 'porcelain-v2' } },
    ])

    const run = await runCalls(binding, ['numbers', 'list'], { CALLS_ACCOUNT: 'acme' }, [])

    expect(run).toEqual({
      exitCode: 1,
      output: [{ stream: 'stderr', text: "the output form 'porcelain-v2' is not supported\n" }],
      configs: [],
    })
  })
})

describe('a rejected operation exits 1', () => {
  it('an operation that rejects writes its message to stderr and exits 1', async () => {
    const run = await runCalls(CALLS_BINDING, ['calls', 'get', 'call-404'], { CALLS_ACCOUNT: 'acme' }, [])

    expect({ exitCode: run.exitCode, output: run.output }).toEqual({
      exitCode: 1,
      output: [{ stream: 'stderr', text: "no call 'call-404'\n" }],
    })
  })
})

const ARGVS: readonly (readonly string[])[] = [
  ['calls', 'list', '--since', '2026-11-01', '--limit', '5'],
  ['calls', 'get', 'call-1', 'call-2'],
  ['calls', 'list', 'acme', '--limit', '5'],
  ['calls', 'list', 'acme', '--since', '2026-11-01', '--limit', 'five'],
  ['calls', 'list', 'acme', '--limit', '5', '--since'],
  ['calls', 'get', 'call-1', '--verbose'],
  ['calls', 'get', 'call-1', '--account'],
]

describe('an argv that does not fit the input is a usage error', () => {
  it('an argv with a missing, extra or mistyped argument, an option without its value or an unknown option writes a usage error to stderr, exits 64 and never calls createSdk', async () => {
    const runs = await Promise.all(ARGVS.map(argv => runCalls(CALLS_BINDING, argv, { CALLS_ACCOUNT: 'acme' }, [])))

    expect(runs).toEqual([
      { exitCode: 64, output: [{ stream: 'stderr', text: 'the argument <account> is missing\n' }], configs: [] },
      { exitCode: 64, output: [{ stream: 'stderr', text: "the argument 'call-2' is unexpected\n" }], configs: [] },
      { exitCode: 64, output: [{ stream: 'stderr', text: 'the option --since is missing\n' }], configs: [] },
      { exitCode: 64, output: [{ stream: 'stderr', text: "the option --limit takes a number, not 'five'\n" }], configs: [] },
      { exitCode: 64, output: [{ stream: 'stderr', text: 'the option --since needs a value\n' }], configs: [] },
      { exitCode: 64, output: [{ stream: 'stderr', text: 'the option --verbose is unknown\n' }], configs: [] },
      { exitCode: 64, output: [{ stream: 'stderr', text: 'the global option --account needs a value\n' }], configs: [] },
    ])
  })
})

describe('an exit-code operation writes nothing and exits 0', () => {
  it('an exit-code operation that resolves writes nothing to stdout and exits 0', async () => {
    const run = await runCalls(CALLS_BINDING, ['numbers', 'release', '+15550100'], { CALLS_ACCOUNT: 'acme' }, [])

    expect({ exitCode: run.exitCode, output: run.output }).toEqual({ exitCode: 0, output: [] })
  })
})

describe('an invalid binding exits 1', () => {
  it('main given a binding that is not a compiled cli.binding.json writes to stderr, exits 1 and never calls createSdk', async () => {
    const run = await runCalls({ operations: [] }, ['numbers', 'list'], { CALLS_ACCOUNT: 'acme' }, [])

    expect({ exitCode: run.exitCode, streams: run.output.map(write => write.stream), configs: run.configs }).toEqual({
      exitCode: 1,
      streams: ['stderr'],
      configs: [],
    })
  })
})

describe('an invalid opencli template exits 1', () => {
  it('--opencli given a template that is not a compiled OpenCLI template writes to stderr and exits 1', async () => {
    const run = await runOpenCli({ opencli: '0.1', info: { title: 'acme-calls', version: '1.0.0' } }, CALLS_VERSION)

    expect({ exitCode: run.exitCode, streams: run.output.map(write => write.stream), configs: run.configs }).toEqual({
      exitCode: 1,
      streams: ['stderr'],
      configs: [],
    })
  })
})

describe('an operation the sdk lacks exits 1', () => {
  it('an operation path the sdk does not provide writes to stderr and exits 1', async () => {
    const binding = bindingWith([
      { operation: ['numbers', 'port'], command: ['numbers', 'port'], input: [], output: { parser: 'exit-code' } },
    ])

    const run = await runCalls(binding, ['numbers', 'port'], { CALLS_ACCOUNT: 'acme' }, [])

    expect({ exitCode: run.exitCode, output: run.output }).toEqual({
      exitCode: 1,
      output: [{ stream: 'stderr', text: 'the sdk has no operation numbers.port\n' }],
    })
  })
})

describe('an unknown command is a usage error', () => {
  it('an argv that matches no bound command writes a usage error to stderr, exits 64 and never calls createSdk', async () => {
    const run = await runCalls(CALLS_BINDING, ['calls', 'delete', 'call-1'], { CALLS_ACCOUNT: 'acme' }, [])

    expect(run).toEqual({
      exitCode: 64,
      output: [{ stream: 'stderr', text: "no command matches 'calls delete call-1'\n" }],
      configs: [],
    })
  })
})

describe('main builds the config from the global options', () => {
  it("main builds the config from each global option's argv flag, falling back to its env variable, validates it, then calls createSdk with it", async () => {
    const fromArgv = await runCalls(
      CALLS_BINDING,
      ['numbers', 'release', '--account', 'from-argv', '+15550100'],
      { CALLS_ACCOUNT: 'from-env' },
      [],
    )
    const fromEnv = await runCalls(CALLS_BINDING, ['numbers', 'release', '+15550100'], { CALLS_ACCOUNT: 'from-env' }, [])

    expect([fromArgv, fromEnv].map(run => ({ exitCode: run.exitCode, configs: run.configs }))).toEqual([
      { exitCode: 0, configs: [{ account: 'from-argv' }] },
      { exitCode: 0, configs: [{ account: 'from-env' }] },
    ])
  })
})

const idsOf = (text: string): readonly string[] => {
  const calls: unknown = JSON.parse(text)
  return Array.isArray(calls)
    ? calls.map((call: unknown) => (typeof call === 'object' && call !== null && 'id' in call ? String(call.id) : ''))
    : []
}

describe('main reads the operation input from argv', () => {
  it('main reads positionals in order, options as a flag and its value, switches as true when given and false when absent, and global flags anywhere in argv', async () => {
    const missedOnly = await runCalls(
      CALLS_BINDING,
      ['calls', 'list', '--account', 'acme', 'acme', '--missed', '--limit', '1', '--since', '2026-11-02'],
      {},
      [],
    )
    const all = await runCalls(
      CALLS_BINDING,
      ['calls', 'list', 'acme', '--since', '2026-11-01', '--limit', '5'],
      { CALLS_ACCOUNT: 'acme' },
      [],
    )

    expect([missedOnly, all].map(run => ({ exitCode: run.exitCode, ids: run.output.flatMap(write => idsOf(write.text)) }))).toEqual([
      { exitCode: 0, ids: ['call-2'] },
      { exitCode: 0, ids: ['call-1', 'call-2', 'call-3'] },
    ])
  })
})

describe('--opencli without a version exits 1', () => {
  it('--opencli with no-version writes to stderr, exits 1 and never calls createSdk', async () => {
    const run = await runOpenCli(CALLS_OPENCLI, { kind: 'no-version' })

    expect({ exitCode: run.exitCode, streams: run.output.map(write => write.stream), configs: run.configs }).toEqual({
      exitCode: 1,
      streams: ['stderr'],
      configs: [],
    })
  })
})

describe('--opencli prints the document and exits 0', () => {
  it('--opencli writes the OpenCLI document for the template and found version to stdout as JSON, exits 0 and never calls createSdk', async () => {
    const run = await runOpenCli(CALLS_OPENCLI, { kind: 'found', version: '7.8.9' })

    expect(run).toEqual({
      exitCode: 0,
      output: [
        {
          stream: 'stdout',
          text: `{
  "opencli": "0.1",
  "info": {
    "title": "acme-calls",
    "version": "7.8.9"
  },
  "command": {
    "name": "acme-calls",
    "options": [],
    "arguments": [],
    "commands": [],
    "exitCodes": [
      {
        "code": 0,
        "description": "success"
      }
    ]
  }
}
`,
        },
      ],
      configs: [],
    })
  })
})
