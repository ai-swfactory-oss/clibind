import { describe, expect, it } from 'vitest'

import type { DataObject } from './json-tree'
import { readCli } from './read-cli'

const FILE: DataObject = {
  name: 'calls',
  description: 'Reads phone calls.',
  commands: { ping: { ping: { description: 'Says if the service answers.' } } },
}

describe('a CLI file that is valid', () => {
  it('a command with only a description takes nothing and prints JSON', () => {
    expect(readCli(FILE)).toStrictEqual({
      ok: true,
      value: {
        name: 'calls',
        description: 'Reads phone calls.',
        globals: [],
        jsonSwitch: { kind: 'absent' },
        groups: {},
        close: { kind: 'absent' },
        commands: [
          {
            words: ['ping'],
            operation: ['ping'],
            arguments: [],
            description: 'Says if the service answers.',
            hidden: false,
            input: [],
            constants: [],
            output: 'json',
            exits: {},
            resultExits: [],
            usageExit: 64,
            defectExit: 1,
            needsTerminal: false,
          },
        ],
      },
    })
  })

  it('the keys above a command are its operation', () => {
    expect(
      readCli({
        ...FILE,
        groups: { calls: 'Reads calls.' },
        commands: {
          calls: {
            list: { 'calls list': { description: 'Lists calls.', hidden: true, output: { lines: {} }, exits: { 'not-found': 3 } } },
          },
        },
      }),
    ).toMatchObject({
      ok: true,
      value: {
        groups: { calls: 'Reads calls.' },
        commands: [
          {
            words: ['calls', 'list'],
            operation: ['calls', 'list'],
            description: 'Lists calls.',
            hidden: true,
            output: 'lines',
            exits: { 'not-found': 3 },
            resultExits: [],
            usageExit: 64,
            defectExit: 1,
            needsTerminal: false,
          },
        ],
      },
    })
  })

  it('a command whose key is empty has no words', () => {
    expect(readCli({ ...FILE, commands: { start: { '': { description: 'Starts a session.' } } } })).toMatchObject({
      ok: true,
      value: { commands: [{ words: [], operation: ['start'], description: 'Starts a session.' }] },
    })
  })

  it('a text form with no line is a line of the item itself', () => {
    expect(
      readCli({
        ...FILE,
        commands: { ping: { ping: { description: 'Says if it answers.', output: { text: { each: { lines: {} } } } } } },
      }),
    ).toMatchObject({
      ok: true,
      value: { commands: [{ output: { kind: 'text', each: ['lines'], line: [{ kind: 'field', field: [] }] } }] },
    })
  })

  it('the codes of a result, a usage error and a defect are read as data', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          ping: {
            ping: {
              description: 'Says if it answers.',
              resultExits: { report: { verdict: { blocked: { code: 2, description: 'The call is blocked.' } } } },
              usageExit: 2,
              defectExit: 0,
            },
          },
        },
      }),
    ).toMatchObject({
      ok: true,
      value: {
        commands: [
          {
            resultExits: [{ field: ['report', 'verdict'], value: 'blocked', code: 2, description: 'The call is blocked.' }],
            usageExit: 2,
            defectExit: 0,
          },
        ],
      },
    })
  })

  it('a command with no codes has 64 for a usage error and 1 for a defect', () => {
    expect(readCli({ ...FILE, commands: { ping: { ping: { description: 'Says if it answers.' } } } })).toMatchObject({
      ok: true,
      value: { commands: [{ resultExits: [], usageExit: 64, defectExit: 1 }] },
    })
  })

  it('the child-ending form is read as data', () => {
    expect(
      readCli({ ...FILE, commands: { open: { open: { description: 'Opens a shell.', output: { 'child-ending': {} } } } } }),
    ).toMatchObject({ ok: true, value: { commands: [{ output: 'child-ending' }] } })
  })

  it('a command that requires a terminal is read as data', () => {
    expect(
      readCli({ ...FILE, commands: { ping: { ping: { description: 'Says if it answers.', terminal: { required: {} } } } } }),
    ).toMatchObject({ ok: true, value: { commands: [{ needsTerminal: true }] } })
  })

  it('a json switch and a text form are read as data', () => {
    expect(
      readCli({
        ...FILE,
        jsonSwitch: { flag: '--json', description: 'Print JSON.' },
        commands: {
          list: {
            list: {
              description: 'Lists calls.',
              output: {
                text: { each: { page: { calls: {} } }, line: [{ field: { id: {} } }, { text: '  ' }, { field: { caller: { name: {} } } }] },
              },
            },
          },
        },
      }),
    ).toMatchObject({
      ok: true,
      value: {
        jsonSwitch: { kind: 'given', value: { flag: '--json', description: 'Print JSON.' } },
        commands: [
          {
            output: {
              kind: 'text',
              each: ['page', 'calls'],
              line: [
                { kind: 'field', field: ['id'] },
                { kind: 'text', text: '  ' },
                { kind: 'field', field: ['caller', 'name'] },
              ],
            },
          },
        ],
      },
    })
  })

  it('a global fills the config', () => {
    expect(readCli({ ...FILE, globals: { auth: { token: { string: { env: 'CALLS_TOKEN', description: 'The token.' } } } } })).toMatchObject(
      { ok: true, value: { globals: [{ env: ['CALLS_TOKEN'], field: ['auth', 'token'] }] } },
    )
  })

  it('a string, a number and a choice are globals with only a flag', () => {
    expect(
      readCli({
        ...FILE,
        globals: {
          settings: { string: { flag: '--settings', description: 'The settings.' } },
          limit: { number: { flag: '--limit', description: 'How many calls.', default: 5 } },
          level: { choice: { flag: '--level', description: 'How much to say.', values: { low: {}, high: {} } } },
        },
      }),
    ).toMatchObject({
      ok: true,
      value: {
        globals: [
          { flag: '--settings', env: [], type: 'string', presence: { kind: 'required' } },
          { flag: '--limit', env: [], type: 'number', presence: { kind: 'defaulted', value: 5 } },
          { flag: '--level', env: [], type: { values: ['low', 'high'] }, presence: { kind: 'required' } },
        ],
      },
    })
  })

  it('an optional global can have only a flag', () => {
    expect(
      readCli({
        ...FILE,
        globals: {
          settings: { 'optional-string': { flag: '--settings', description: 'The settings.' } },
          limit: { 'optional-number': { flag: '--limit', description: 'How many calls.' } },
          level: { 'optional-choice': { flag: '--level', description: 'How much to say.', values: { low: {}, high: {} } } },
        },
      }),
    ).toMatchObject({
      ok: true,
      value: {
        globals: [
          { flag: '--settings', env: [], type: 'string', presence: { kind: 'optional' } },
          { flag: '--limit', env: [], type: 'number', presence: { kind: 'optional' } },
          { flag: '--level', env: [], type: { values: ['low', 'high'] }, presence: { kind: 'optional' } },
        ],
      },
    })
  })

  it('a switch is a global with only a flag', () => {
    expect(readCli({ ...FILE, globals: { quiet: { switch: { flag: '--quiet', description: 'Say less.' } } } })).toMatchObject({
      ok: true,
      value: { globals: [{ flag: '--quiet', env: [], default: false }] },
    })
  })

  it('positionals are in the order of their positions, whatever their order in the file', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          move: {
            move: {
              description: 'Moves a call.',
              input: {
                to: { string: { position: 2, description: 'The new account.' } },
                id: { string: { position: 1, description: 'The call.' } },
              },
            },
          },
        },
      }),
    ).toMatchObject({ ok: true, value: { commands: [{ input: [{ field: ['id'] }, { field: ['to'] }] }] } })
  })

  it('an input whose keys are 0 and 1 fills two arguments, and a whole argument has its own name', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          get: {
            get: {
              description: 'Prints one call.',
              input: {
                '0': { string: { position: 1, name: 'id', description: 'The call.' } },
                '1': { details: { constant: { value: true } } },
              },
            },
          },
        },
      }),
    ).toMatchObject({
      ok: true,
      value: {
        commands: [{ arguments: ['id', '1'], input: [{ field: ['id'] }], constants: [{ field: ['1', 'details'], value: true }] }],
      },
    })
  })

  it('a field named like a list may hold other fields', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          call: {
            call: {
              description: 'Calls a number.',
              input: { numbers: { home: { string: { flag: '--home', description: 'The number to call.' } } } },
            },
          },
        },
      }),
    ).toMatchObject({ ok: true, value: { commands: [{ input: [{ field: ['numbers', 'home'] }] }] } })
  })

  it('a field may be named like an input type', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          call: {
            call: {
              description: 'Calls a number.',
              input: { number: { string: { position: 1, description: 'The number to call.' } } },
            },
          },
        },
      }),
    ).toMatchObject({ ok: true, value: { commands: [{ input: [{ field: ['number'], type: 'string' }] }] } })
  })

  it('a close is read as the path of its operation', () => {
    expect(readCli({ ...FILE, close: { session: { end: {} } } })).toMatchObject({
      ok: true,
      value: { close: { kind: 'given', value: ['session', 'end'] } },
    })
  })

  it('a file with no close has nothing to close', () => {
    expect(readCli(FILE)).toMatchObject({ ok: true, value: { close: { kind: 'absent' } } })
  })
})

describe('a CLI file that is not valid is refused naming the place', () => {
  it('a close that names no operation is refused naming its path', () => {
    expect(readCli({ ...FILE, close: {} })).toMatchObject({ error: { issues: ['close: A close names one operation'] } })
  })

  it('a close that names two operations is refused naming its path', () => {
    expect(readCli({ ...FILE, close: { end: {}, session: { end: {} } } })).toMatchObject({
      error: { issues: ['close: A close names one operation'] },
    })
  })

  it('a key that the file does not have', () => {
    expect(readCli({ ...FILE, sdk: {} })).toStrictEqual({
      ok: false,
      error: {
        kind: 'invalid-cli',
        issues: ['the file: Unrecognized key: "sdk"'],
        message: 'the CLI file is not valid:\nthe file: Unrecognized key: "sdk"',
      },
    })
  })

  it('a value that is not an object', () => {
    expect(readCli([])).toMatchObject({ ok: false, error: { issues: ['the file: Invalid input: expected object, received array'] } })
  })

  it('a file with no command', () => {
    expect(readCli({ ...FILE, commands: {} })).toMatchObject({
      ok: false,
      error: { issues: ['commands: A CLI needs at least one command'] },
    })
  })

  it('an exit code above 125 and one below 1', () => {
    expect(
      readCli({ ...FILE, commands: { ping: { ping: { description: 'Says if it answers.', exits: { offline: 126, lost: -1 } } } } }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'commands.ping.ping.exits.offline: Too big: expected number to be <=125',
          'commands.ping.ping.exits.lost: Too small: expected number to be >=0',
        ],
      },
    })
  })

  it('a command with two output forms', () => {
    expect(
      readCli({ ...FILE, commands: { ping: { ping: { description: 'Says if it answers.', output: { json: {}, lines: {} } } } } }),
    ).toMatchObject({ ok: false, error: { issues: ['commands.ping.ping.output: A command has one output form'] } })
  })

  it('a text form whose path names two fields, and one whose line is empty', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          list: { list: { description: 'Lists calls.', output: { text: { each: { calls: {}, page: {} }, line: [{ text: 'call' }] } } } },
          ping: { ping: { description: 'Says if it answers.', output: { text: { line: [] } } } },
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'commands.list.list.output.text.each: A path names one field',
          'commands.ping.ping.output.text.line: Too small: expected array to have >=1 items',
        ],
      },
    })
  })

  it('a terminal with another key than required is refused naming its path', () => {
    expect(
      readCli({
        ...FILE,
        commands: { ping: { ping: { description: 'Says if it answers.', terminal: { required: {}, wanted: {} } } } },
      }),
    ).toMatchObject({ ok: false, error: { issues: ['commands.ping.ping.terminal: Unrecognized key: "wanted"'] } })
  })

  it('a terminal with no key is refused naming its path', () => {
    expect(readCli({ ...FILE, commands: { ping: { ping: { description: 'Says if it answers.', terminal: {} } } } })).toMatchObject({
      ok: false,
      error: { issues: ['commands.ping.ping.terminal.required: Invalid input: expected object, received undefined'] },
    })
  })

  it('an exit code of -1, 126 or 1.5 is refused naming the entry', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          ping: {
            ping: {
              description: 'Says if it answers.',
              resultExits: { ok: { false: { code: -1, description: 'It is down.' } } },
              usageExit: 126,
              defectExit: 1.5,
            },
          },
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'commands.ping.ping.usageExit: Too big: expected number to be <=125',
          'commands.ping.ping.defectExit: Invalid input: expected int, received number',
        ],
      },
    })
  })

  it('a result code that is out of range, or has no description, is refused naming the entry', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          ping: {
            ping: {
              description: 'Says if it answers.',
              resultExits: { ok: { false: { code: -1, description: 'It is down.' }, true: { code: 3 } } },
            },
          },
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'commands.ping.ping.resultExits.ok.false.code: Too small: expected number to be >=0',
          'commands.ping.ping.resultExits.ok.true.description: Invalid input: expected string, received undefined',
        ],
      },
    })
  })

  it('a child-ending command with resultExits is refused', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          open: {
            open: {
              description: 'Opens a shell.',
              output: { 'child-ending': {} },
              resultExits: { kind: { exited: { code: 3, description: 'The shell ended.' } } },
            },
          },
        },
      }),
    ).toMatchObject({
      ok: false,
      error: { issues: ['commands.open.open.resultExits: A child that ended has no code for its result'] },
    })
  })

  it('result codes of two fields, and those of a stream, are refused', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          ping: {
            ping: {
              description: 'Says if it answers.',
              resultExits: {
                ok: { false: { code: 1, description: 'It is down.' } },
                late: { true: { code: 2, description: 'It is late.' } },
              },
            },
          },
          follow: {
            follow: {
              description: 'Prints calls.',
              output: { 'json-stream': {} },
              resultExits: { missed: { true: { code: 1, description: 'A call is missed.' } } },
            },
          },
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'commands.ping.ping.resultExits: The codes of a result are for the values of one field',
          'commands.follow.follow.resultExits: A stream has no code for its result',
        ],
      },
    })
  })

  it('a json switch with no dash', () => {
    expect(readCli({ ...FILE, jsonSwitch: { flag: 'json', description: 'Print JSON.' } })).toMatchObject({
      ok: false,
      error: { kind: 'invalid-cli' },
    })
  })

  it('a command under no operation, and words with two spaces between them', () => {
    expect(
      readCli({ ...FILE, commands: { ping: { description: 'Says if it answers.' }, list: { 'calls  list': { description: 'Lists.' } } } }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'commands.ping: A command is under the operation it calls',
          'commands.list.calls  list: The words of a command are separated by one space',
        ],
      },
    })
  })

  it('defaults of the wrong type, and a default that is not a word of its choice', () => {
    expect(
      readCli({
        ...FILE,
        globals: { account: { string: { flag: '--account', env: 'CALLS_ACCOUNT', default: 7, description: 'The account.' } } },
        commands: {
          list: {
            list: {
              description: 'Lists calls.',
              input: {
                limit: { number: { flag: '--limit', default: '20', description: 'How many calls.' } },
                state: { choice: { flag: '--state', values: { open: {}, closed: {} }, default: 'Open', description: 'Which calls.' } },
              },
            },
          },
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'globals.account.string.default: Invalid input: expected string, received number',
          'commands.list.list.input.limit.number.default: Invalid input: expected number, received string',
          'commands.list.list.input.state.choice: The default is not one of the values',
        ],
      },
    })
  })

  it('a hidden input that is required, and a switch on by default that nothing turns off', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          list: {
            list: {
              description: 'Lists calls.',
              input: {
                since: { string: { flag: '--since', hidden: true, description: 'First day.' } },
                color: { switch: { flag: '--color', default: true, description: 'Use colours.' } },
              },
            },
          },
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'commands.list.list.input.since.string: An input that is required cannot be hidden',
          'commands.list.list.input.color.switch: A switch that is on by default needs a negation to turn it off',
        ],
      },
    })
  })

  it('an input with no place, one with two, a positional and a switch read from the environment, and a switch with a position', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          list: {
            list: {
              description: 'Lists calls.',
              input: {
                since: { string: { description: 'First day.' } },
                until: { string: { flag: '--until', position: 1, description: 'Last day.' } },
                token: { string: { position: 2, env: 'CALLS_TOKEN', description: 'The token.' } },
                color: { switch: { flag: '--color', env: 'CALLS_COLOR', description: 'Use colours.' } },
                missed: { switch: { position: 3, description: 'Only missed calls.' } },
              },
            },
          },
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'commands.list.list.input.since: An input has either a flag or a position',
          'commands.list.list.input.until: An input has either a flag or a position',
          'commands.list.list.input.token: Only an option of a command is read from the environment',
          'commands.list.list.input.color: Only an option of a command is read from the environment',
          'commands.list.list.input.missed: A switch has a flag',
        ],
      },
    })
  })

  it('aliases of an input and of a global that have no flag, and an alias that is not a flag', () => {
    expect(
      readCli({
        ...FILE,
        globals: { token: { string: { env: 'CALLS_TOKEN', aliases: ['-t'], description: 'The token.' } } },
        commands: {
          get: {
            get: {
              description: 'Prints one call.',
              input: {
                id: { string: { position: 1, aliases: ['-i'], description: 'The call.' } },
                page: { number: { flag: '--page', aliases: ['p'], description: 'The page.' } },
              },
            },
          },
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'globals.token: Only a global with a flag has aliases',
          'commands.get.get.input.id: Only an input with a flag has aliases',
          'commands.get.get.input.page.number.aliases.0: Invalid string: must match pattern /^--?[A-Za-z0-9][-A-Za-z0-9]*$/',
        ],
      },
    })
  })

  it('a list among the globals', () => {
    expect(
      readCli({
        ...FILE,
        globals: { regions: { strings: { flag: '--region', env: 'CALLS_REGIONS', description: 'The regions.' } } },
      }),
    ).toMatchObject({ ok: false, error: { issues: ['globals.regions: A global is not a list'] } })
  })

  it('positions with a gap', () => {
    expect(
      readCli({
        ...FILE,
        commands: { get: { get: { description: 'Prints a call.', input: { id: { string: { position: 2, description: 'The call.' } } } } } },
      }),
    ).toMatchObject({ ok: false, error: { issues: ['commands.get.get.input: The positions run from 1, each used once'] } })
  })

  it('a whole argument with no name, a field with one, and arguments that do not run from 0', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          get: { get: { description: 'Prints a call.', input: { '1': { string: { flag: '--id', description: 'The call.' } } } } },
          list: {
            list: {
              description: 'Lists calls.',
              input: { since: { string: { flag: '--since', name: 'day', description: 'First day.' } } },
            },
          },
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'commands.get.get.input.1: An input that is a whole argument needs a name',
          'commands.get.get.input: The arguments run from 0, each used once',
          'commands.list.list.input.since: Only an input that is a whole argument has a name',
        ],
      },
    })
  })

  it('a global with no variable, a position, a name, a hidden one and a constant', () => {
    expect(
      readCli({
        ...FILE,
        globals: {
          account: { string: { description: 'The account.' } },
          region: { string: { position: 1, env: 'CALLS_REGION', description: 'The region.' } },
          token: { string: { env: 'CALLS_TOKEN', name: 'secret', description: 'The token.' } },
          page: { 'optional-number': { flag: '--page', env: 'CALLS_PAGE', hidden: true, description: 'The page.' } },
          color: { switch: { env: 'CALLS_COLOR', description: 'Use colours.' } },
          mode: { constant: { value: 'fast' } },
        },
      }),
    ).toMatchObject({
      ok: false,
      error: {
        issues: [
          'globals.account: A global has a flag or an environment variable',
          'globals.region: A global has no position',
          'globals.token: A global has no name of its own',
          'globals.page: A global cannot be hidden',
          'globals.color: A switch has a flag',
          'globals.mode: A global is not a constant',
        ],
      },
    })
  })

  it('a global with neither a flag nor a variable is refused naming both', () => {
    expect(readCli({ ...FILE, globals: { settings: { string: { description: 'The settings.' } } } })).toMatchObject({
      ok: false,
      error: { issues: ['globals.settings: A global has a flag or an environment variable'] },
    })
  })

  it('a switch with neither a flag nor a variable is refused once', () => {
    expect(readCli({ ...FILE, globals: { quiet: { switch: { description: 'Say less.' } } } })).toMatchObject({
      ok: false,
      error: { issues: ['globals.quiet: A switch has a flag'] },
    })
  })

  it('parts that do not fit together', () => {
    expect(readCli({ ...FILE, groups: { calls: 'Reads calls.' } })).toMatchObject({
      ok: false,
      error: { issues: ["the group 'calls' holds no command"] },
    })
  })

  it('a command with two inputs that are the whole of stdin is refused naming both', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          store: {
            store: {
              description: 'Stores a value.',
              input: { value: { 'stdin-json': { description: 'The value.' } }, note: { 'stdin-text': { description: 'The note.' } } },
            },
          },
        },
      }),
    ).toMatchObject({ ok: false, error: { issues: ["the command 'store' reads stdin for both value and note"] } })
  })

  it('a command with the whole of stdin and an input that can read stdin is refused naming both', () => {
    expect(
      readCli({
        ...FILE,
        commands: {
          store: {
            store: {
              description: 'Stores a value.',
              input: {
                value: { 'stdin-json': { description: 'The value.' } },
                schema: { string: { flag: '--schema', stdin: {}, description: 'The schema.' } },
              },
            },
          },
        },
      }),
    ).toMatchObject({ ok: false, error: { issues: ["the command 'store' reads stdin for both value and schema"] } })
  })
})
