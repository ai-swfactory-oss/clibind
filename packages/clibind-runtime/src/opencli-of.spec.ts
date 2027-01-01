import { describe, expect, it } from 'vitest'

import { BY_STATE, CALLS, LIST, RECENT } from '../tests/calls'
import { openCliOf } from './opencli-of'

describe('the OpenCLI document of a CLI', () => {
  it('lists every group, command, input and exit code', () => {
    expect(openCliOf(CALLS)).toStrictEqual({
      opencli: '0.1',
      info: {
        title: 'calls',
      },
      command: {
        name: 'calls',
        description: 'Reads phone calls.',
        hidden: false,
        options: [
          {
            name: '--account',
            aliases: [],
            description: 'The account to read. Read from CALLS_ACCOUNT when absent.',
            hidden: false,
            required: false,
            arguments: [
              {
                name: 'account',
                required: true,
                acceptedValues: [],
              },
            ],
            metadata: [],
          },
        ],
        arguments: [],
        commands: [
          {
            name: 'calls',
            description: 'Reads calls.',
            hidden: false,
            options: [],
            arguments: [],
            commands: [
              {
                name: 'list',
                description: 'Lists calls.',
                hidden: false,
                options: [
                  {
                    name: '--since',
                    aliases: [],
                    description: 'First day.',
                    hidden: false,
                    required: true,
                    arguments: [
                      {
                        name: 'since',
                        required: true,
                        acceptedValues: [],
                      },
                    ],
                    metadata: [],
                  },
                ],
                arguments: [],
                commands: [],
                exitCodes: [
                  {
                    code: 0,
                    description: 'success',
                  },
                  {
                    code: 1,
                    description: 'failed',
                  },
                  {
                    code: 3,
                    description: 'not-found',
                  },
                  {
                    code: 64,
                    description: 'usage',
                  },
                  {
                    code: 130,
                    description: 'interrupted',
                  },
                  {
                    code: 141,
                    description: 'broken-pipe',
                  },
                  {
                    code: 143,
                    description: 'terminated',
                  },
                ],
              },
              {
                name: 'get',
                description: 'Prints one call.',
                hidden: false,
                options: [],
                arguments: [
                  {
                    name: 'id',
                    description: 'The call.',
                    hidden: false,
                    required: true,
                    acceptedValues: [],
                    metadata: [],
                  },
                ],
                commands: [],
                exitCodes: [
                  {
                    code: 0,
                    description: 'success',
                  },
                  {
                    code: 1,
                    description: 'failed',
                  },
                  {
                    code: 64,
                    description: 'usage',
                  },
                  {
                    code: 130,
                    description: 'interrupted',
                  },
                  {
                    code: 141,
                    description: 'broken-pipe',
                  },
                  {
                    code: 143,
                    description: 'terminated',
                  },
                ],
              },
            ],
            exitCodes: [],
          },
        ],
        exitCodes: [
          {
            code: 0,
            description: 'success',
          },
          {
            code: 1,
            description: 'failed',
          },
          {
            code: 3,
            description: 'not-found',
          },
          {
            code: 64,
            description: 'usage',
          },
          {
            code: 130,
            description: 'interrupted',
          },
          {
            code: 141,
            description: 'broken-pipe',
          },
          {
            code: 143,
            description: 'terminated',
          },
        ],
        metadata: [],
      },
    })
  })

  it('every command lists the exit codes 130 and 143', () => {
    expect(openCliOf({ ...CALLS, commands: [{ ...LIST, words: ['list'], exits: {} }] })).toMatchObject({
      command: {
        commands: [
          {
            exitCodes: [
              { code: 0 },
              { code: 1 },
              { code: 64 },
              { code: 130, description: 'interrupted' },
              { code: 141 },
              { code: 143, description: 'terminated' },
            ],
          },
        ],
      },
    })
  })

  it('a defaulted and an optional input are not required, and the default is metadata', () => {
    expect(openCliOf({ ...CALLS, commands: [RECENT] })).toMatchObject({
      command: {
        commands: [
          {
            commands: [
              {
                options: [
                  {
                    name: '--limit',
                    aliases: [],
                    description: 'How many calls.',
                    hidden: false,
                    required: false,
                    arguments: [
                      {
                        name: 'limit',
                        required: true,
                        acceptedValues: [],
                      },
                    ],
                    metadata: [
                      {
                        name: 'default',
                        value: 20,
                      },
                    ],
                  },
                  {
                    name: '--since',
                    aliases: [],
                    description: 'First day.',
                    hidden: false,
                    required: false,
                    arguments: [
                      {
                        name: 'since',
                        required: true,
                        acceptedValues: [],
                      },
                    ],
                    metadata: [],
                  },
                ],
                arguments: [
                  {
                    name: 'account',
                    description: 'Whose calls.',
                    hidden: false,
                    required: true,
                    acceptedValues: [],
                    metadata: [],
                  },
                ],
              },
            ],
          },
        ],
      },
    })
  })

  it('a choice lists its accepted words', () => {
    expect(openCliOf({ ...CALLS, commands: [BY_STATE] })).toMatchObject({
      command: {
        commands: [
          {
            commands: [
              {
                options: [
                  {
                    arguments: [
                      {
                        name: 'state',
                        required: true,
                        acceptedValues: ['open', 'closed'],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    })
  })

  it('an environment setting is metadata of the root command and not an option', () => {
    expect(
      openCliOf({
        ...CALLS,
        globals: [
          {
            kind: 'environment',
            env: ['CALLS_ACCOUNT'],
            field: ['account'],
            type: 'string',
            presence: { kind: 'required' },
            description: 'The account to read.',
          },
        ],
        commands: [BY_STATE],
      }),
    ).toStrictEqual({
      opencli: '0.1',
      info: {
        title: 'calls',
      },
      command: {
        name: 'calls',
        description: 'Reads phone calls.',
        hidden: false,
        options: [],
        arguments: [],
        commands: [
          {
            name: 'calls',
            description: 'Reads calls.',
            hidden: false,
            options: [],
            arguments: [],
            commands: [
              {
                name: 'by-state',
                description: 'Lists the calls in one state.',
                hidden: false,
                options: [
                  {
                    name: '--state',
                    aliases: [],
                    description: 'Which calls.',
                    hidden: false,
                    required: false,
                    arguments: [
                      {
                        name: 'state',
                        required: true,
                        acceptedValues: ['open', 'closed'],
                      },
                    ],
                    metadata: [
                      {
                        name: 'default',
                        value: 'open',
                      },
                    ],
                  },
                ],
                arguments: [],
                commands: [],
                exitCodes: [
                  {
                    code: 0,
                    description: 'success',
                  },
                  {
                    code: 1,
                    description: 'failed',
                  },
                  {
                    code: 64,
                    description: 'usage',
                  },
                  {
                    code: 130,
                    description: 'interrupted',
                  },
                  {
                    code: 141,
                    description: 'broken-pipe',
                  },
                  {
                    code: 143,
                    description: 'terminated',
                  },
                ],
              },
            ],
            exitCodes: [],
          },
        ],
        exitCodes: [
          {
            code: 0,
            description: 'success',
          },
          {
            code: 1,
            description: 'failed',
          },
          {
            code: 64,
            description: 'usage',
          },
          {
            code: 130,
            description: 'interrupted',
          },
          {
            code: 141,
            description: 'broken-pipe',
          },
          {
            code: 143,
            description: 'terminated',
          },
        ],
        metadata: [
          {
            name: 'environment',
            value: {
              name: 'CALLS_ACCOUNT',
              description: 'The account to read.',
              hidden: false,
              required: true,
              acceptedValues: [],
              metadata: [],
            },
          },
        ],
      },
    })
  })

  it('a hidden command and a hidden input are marked, and the command lists its own exit codes', () => {
    expect(
      openCliOf({
        ...CALLS,
        commands: [
          {
            ...RECENT,
            hidden: true,
            input: [
              {
                kind: 'positional',
                field: ['account'],
                type: 'string',
                presence: { kind: 'required' },
                description: 'Whose calls.',
                hidden: false,
              },
              {
                kind: 'option',
                flag: '--limit',
                aliases: [],
                env: [],
                field: ['limit'],
                type: 'number',
                presence: { kind: 'defaulted', value: 20 },
                description: 'How many calls.',
                hidden: true,
              },
              {
                kind: 'option',
                flag: '--since',
                aliases: [],
                env: [],
                field: ['since'],
                type: 'string',
                presence: { kind: 'optional' },
                description: 'First day.',
                hidden: false,
              },
            ],
            exits: { 'not-found': 4 },
            resultExits: [],
            usageExit: 64,
            defectExit: 1,
            needsTerminal: false,
          },
        ],
      }),
    ).toMatchObject({
      command: {
        commands: [
          {
            commands: [
              {
                name: 'recent',
                description: 'Lists recent calls.',
                hidden: true,
                options: [
                  {
                    name: '--limit',
                    aliases: [],
                    description: 'How many calls.',
                    hidden: true,
                    required: false,
                    arguments: [
                      {
                        name: 'limit',
                        required: true,
                        acceptedValues: [],
                      },
                    ],
                    metadata: [
                      {
                        name: 'default',
                        value: 20,
                      },
                    ],
                  },
                  {
                    name: '--since',
                    aliases: [],
                    description: 'First day.',
                    hidden: false,
                    required: false,
                    arguments: [
                      {
                        name: 'since',
                        required: true,
                        acceptedValues: [],
                      },
                    ],
                    metadata: [],
                  },
                ],
                arguments: [
                  {
                    name: 'account',
                    description: 'Whose calls.',
                    hidden: false,
                    required: true,
                    acceptedValues: [],
                    metadata: [],
                  },
                ],
                commands: [],
                exitCodes: [
                  {
                    code: 0,
                    description: 'success',
                  },
                  {
                    code: 1,
                    description: 'failed',
                  },
                  {
                    code: 4,
                    description: 'not-found',
                  },
                  {
                    code: 64,
                    description: 'usage',
                  },
                  {
                    code: 130,
                    description: 'interrupted',
                  },
                  {
                    code: 141,
                    description: 'broken-pipe',
                  },
                  {
                    code: 143,
                    description: 'terminated',
                  },
                ],
              },
            ],
          },
        ],
      },
    })
  })

  it('a group whose commands are all hidden is hidden', () => {
    expect(openCliOf({ ...CALLS, commands: [{ ...LIST, hidden: true }] })).toMatchObject({
      command: {
        commands: [
          {
            name: 'calls',
            description: 'Reads calls.',
            hidden: true,
          },
        ],
      },
    })
  })

  it('a group with one command that is not hidden is not hidden', () => {
    expect(openCliOf({ ...CALLS, commands: [LIST, { ...RECENT, hidden: true }] })).toMatchObject({
      command: {
        commands: [
          {
            name: 'calls',
            hidden: false,
          },
        ],
      },
    })
  })

  it('a switch of a command lists its negation and its default', () => {
    expect(
      openCliOf({
        ...CALLS,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'switch',
                flag: '--details',
                aliases: [],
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
      }),
    ).toMatchObject({
      command: {
        commands: [
          {
            commands: [
              {
                options: [
                  {
                    name: '--details',
                    aliases: [],
                    description: 'Print details.',
                    hidden: false,
                    required: false,
                    arguments: [],
                    metadata: [
                      {
                        name: 'negation',
                        value: '--no-details',
                      },
                      {
                        name: 'default',
                        value: true,
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    })
  })

  it('the codes of a result, a usage error and a defect are listed with their meaning', () => {
    expect(
      openCliOf({
        ...CALLS,
        commands: [
          {
            ...LIST,
            words: ['verify'],
            exits: {},
            resultExits: [{ field: ['ok'], value: 'false', code: 3, description: 'There are findings.' }],
            usageExit: 2,
            defectExit: 4,
            needsTerminal: false,
          },
        ],
      }),
    ).toMatchObject({
      command: {
        commands: [
          {
            exitCodes: [
              { code: 0, description: 'success' },
              { code: 1, description: 'failed' },
              { code: 2, description: 'usage' },
              { code: 3, description: 'There are findings.' },
              { code: 4, description: 'defect' },
              { code: 130, description: 'interrupted' },
              { code: 141, description: 'broken-pipe' },
              { code: 143, description: 'terminated' },
            ],
          },
        ],
        exitCodes: [
          { code: 0 },
          { code: 1 },
          { code: 2 },
          { code: 3 },
          { code: 4 },
          { code: 64, description: 'usage' },
          { code: 130 },
          { code: 141 },
          { code: 143 },
        ],
      },
    })
  })

  it('the json switch is listed after the global options', () => {
    expect(openCliOf({ ...CALLS, jsonSwitch: { kind: 'given', value: { flag: '--json', description: 'Print JSON.' } } })).toMatchObject({
      command: {
        options: [
          { name: '--account' },
          { name: '--json', aliases: [], description: 'Print JSON.', hidden: false, required: false, arguments: [], metadata: [] },
        ],
      },
    })
  })

  it('a global with only a flag and a default, and an optional one, are not required', () => {
    expect(
      openCliOf({
        ...CALLS,
        globals: [
          {
            kind: 'option',
            flag: '--limit',
            aliases: [],
            env: [],
            field: ['limit'],
            type: 'number',
            presence: { kind: 'defaulted', value: 5 },
            description: 'How many calls.',
          },
          {
            kind: 'option',
            flag: '--settings',
            aliases: [],
            env: [],
            field: ['settings'],
            type: 'string',
            presence: { kind: 'optional' },
            description: 'The settings.',
          },
        ],
      }),
    ).toMatchObject({
      command: {
        options: [
          { name: '--limit', description: 'How many calls.', required: false },
          { name: '--settings', description: 'The settings.', required: false },
        ],
      },
    })
  })

  it('a global switch lists its variable and its negation', () => {
    expect(
      openCliOf({
        ...CALLS,
        globals: [
          {
            kind: 'switch',
            flag: '--verbose',
            aliases: [],
            env: ['CALLS_VERBOSE'],
            field: ['verbose'],
            default: false,
            negation: { kind: 'flag', flag: '--quiet' },
            description: 'Say more.',
          },
        ],
      }),
    ).toMatchObject({
      command: {
        options: [
          {
            name: '--verbose',
            aliases: [],
            description: 'Say more. Read from CALLS_VERBOSE when absent.',
            hidden: false,
            required: false,
            arguments: [],
            metadata: [
              {
                name: 'negation',
                value: '--quiet',
              },
            ],
          },
        ],
      },
    })
  })

  it('the second flag of an option, a switch and a global is an alias', () => {
    expect(
      openCliOf({
        ...CALLS,
        globals: [
          {
            kind: 'option',
            flag: '--account',
            aliases: ['-a'],
            env: ['CALLS_ACCOUNT'],
            field: ['account'],
            type: 'string',
            presence: { kind: 'required' },
            description: 'The account to read.',
          },
        ],
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'option',
                flag: '--since',
                aliases: ['-s', '--from'],
                env: [],
                field: ['filter', 'since'],
                type: 'string',
                presence: { kind: 'required' },
                description: 'First day.',
                hidden: false,
              },
              {
                kind: 'switch',
                flag: '--missed',
                aliases: ['-m'],
                field: ['missed'],
                default: false,
                negation: { kind: 'none' },
                description: 'Only missed calls.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toMatchObject({
      command: {
        options: [{ name: '--account', aliases: ['-a'] }],
        commands: [
          {
            commands: [
              {
                options: [
                  { name: '--since', aliases: ['-s', '--from'] },
                  { name: '--missed', aliases: ['-m'] },
                ],
              },
            ],
          },
        ],
      },
    })
  })

  it('an option that may be repeated is marked and lists the words of its choice', () => {
    expect(
      openCliOf({
        ...CALLS,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'repeated-option',
                flag: '--state',
                aliases: [],
                field: ['states'],
                type: { kind: 'choice', values: ['open', 'closed'] },
                presence: { kind: 'required' },
                description: 'Which calls.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toMatchObject({
      command: {
        commands: [
          {
            commands: [
              {
                options: [
                  {
                    name: '--state',
                    required: true,
                    arguments: [{ name: 'states', acceptedValues: ['open', 'closed'] }],
                    metadata: [{ name: 'repeatable', value: true }],
                  },
                ],
              },
            ],
          },
        ],
      },
    })
  })

  it('the opencli document lists the options of the root command on the root', () => {
    expect(openCliOf({ ...CALLS, commands: [...CALLS.commands, { ...BY_STATE, words: [] }] })).toMatchObject({
      command: {
        description: 'Reads phone calls.\n\nWith no command: Lists the calls in one state.',
        options: [
          {
            name: '--state',
            metadata: [
              { name: 'default', value: 'open' },
              { name: 'root-command', value: true },
            ],
          },
          { name: '--account', metadata: [] },
        ],
        commands: [{ name: 'calls' }],
      },
    })
  })

  it('a hidden root command hides its options and is not described', () => {
    expect(openCliOf({ ...CALLS, commands: [...CALLS.commands, { ...BY_STATE, words: [], hidden: true }] })).toMatchObject({
      command: {
        description: 'Reads phone calls.',
        options: [
          { name: '--state', hidden: true },
          { name: '--account', hidden: false },
        ],
      },
    })
  })

  it('the description of a command that requires a terminal says so', () => {
    expect(openCliOf({ ...CALLS, commands: [{ ...LIST, needsTerminal: true }] })).toMatchObject({
      command: { commands: [{ commands: [{ description: 'Lists calls. Needs a terminal.' }] }] },
    })
  })

  it('the description of the root says that the root command requires a terminal', () => {
    expect(openCliOf({ ...CALLS, commands: [{ ...BY_STATE, words: [], needsTerminal: true }] })).toMatchObject({
      command: { description: 'Reads phone calls.\n\nWith no command: Lists the calls in one state. Needs a terminal.' },
    })
  })

  it('the opencli document marks the exit codes of the root command on the root', () => {
    expect(
      openCliOf({
        ...CALLS,
        commands: [
          ...CALLS.commands,
          {
            ...BY_STATE,
            words: [],
            exits: { closed: 7 },
            resultExits: [{ field: ['found'], value: 'false', code: 1, description: 'No call was found.' }],
            usageExit: 2,
            defectExit: 3,
            needsTerminal: false,
          },
        ],
      }),
    ).toMatchObject({
      command: {
        metadata: [
          {
            name: 'root-command',
            value: [
              { code: 0, description: 'success' },
              { code: 1, description: 'failed, No call was found.' },
              { code: 2, description: 'usage' },
              { code: 3, description: 'defect' },
              { code: 7, description: 'closed' },
              { code: 130, description: 'interrupted' },
              { code: 141, description: 'broken-pipe' },
              { code: 143, description: 'terminated' },
            ],
          },
        ],
      },
    })
  })

  it('a hidden root command marks no exit codes on the root', () => {
    expect(openCliOf({ ...CALLS, commands: [...CALLS.commands, { ...BY_STATE, words: [], hidden: true }] })).toMatchObject({
      command: { metadata: [] },
    })
  })

  it('a positional that takes the remaining words is marked as repeatable', () => {
    expect(
      openCliOf({
        ...CALLS,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'repeated-positional',
                field: ['files'],
                type: 'string',
                presence: { kind: 'optional' },
                description: 'The files.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toMatchObject({
      command: {
        commands: [
          { commands: [{ options: [], arguments: [{ name: 'files', required: false, metadata: [{ name: 'repeatable', value: true }] }] }] },
        ],
      },
    })
  })

  it('an option names its variable and is not required, because the variable can hold it', () => {
    expect(
      openCliOf({
        ...CALLS,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'option',
                flag: '--region',
                aliases: [],
                env: ['CALLS_REGION'],
                field: ['region'],
                type: 'string',
                presence: { kind: 'required' },
                description: 'The region.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toMatchObject({
      command: {
        commands: [
          {
            commands: [
              {
                options: [
                  { name: '--region', aliases: [], description: 'The region. Read from CALLS_REGION when absent.', required: false },
                ],
              },
            ],
          },
        ],
      },
    })
  })

  it('a command that runs and has commands under it has exit codes, and a group has none', () => {
    expect(
      openCliOf({
        ...CALLS,
        commands: [
          { ...LIST, words: ['log'] },
          { ...LIST, words: ['log', 'clear'] },
          { ...LIST, words: ['calls', 'list'] },
        ],
      }),
    ).toMatchObject({
      command: {
        commands: [
          {
            name: 'log',
            commands: [{ name: 'clear' }],
            exitCodes: [{ code: 0 }, { code: 1 }, { code: 3 }, { code: 64 }, { code: 130 }, { code: 141 }, { code: 143 }],
          },
          { name: 'calls', commands: [{ name: 'list' }], exitCodes: [] },
        ],
      },
    })
  })

  it('a setting with two variables has the name of the first and describes the second', () => {
    expect(
      openCliOf({
        ...CALLS,
        globals: [
          {
            kind: 'environment',
            env: ['CALLS_TOKEN', 'TOKEN'],
            field: ['token'],
            type: 'string',
            presence: { kind: 'required' },
            description: 'The token.',
          },
        ],
      }),
    ).toMatchObject({
      command: {
        metadata: [{ name: 'environment', value: { name: 'CALLS_TOKEN', description: 'The token. Read from TOKEN when absent.' } }],
      },
    })
  })

  it('an option with two variables describes both in order', () => {
    expect(
      openCliOf({
        ...CALLS,
        globals: [
          {
            kind: 'option',
            flag: '--region',
            aliases: [],
            env: ['CALLS_REGION', 'REGION'],
            field: ['region'],
            type: 'string',
            presence: { kind: 'required' },
            description: 'The region.',
          },
        ],
      }),
    ).toMatchObject({
      command: { options: [{ name: '--region', description: 'The region. Read from CALLS_REGION, then REGION when absent.' }] },
    })
  })

  it('the description of an input that can read stdin says so', () => {
    expect(
      openCliOf({
        ...CALLS,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'positional',
                type: { kind: 'path-or-stdin' },
                presence: { kind: 'required' },
                field: ['file'],
                description: 'The file.',
                hidden: false,
              },
              {
                kind: 'repeated-option',
                flag: '--input',
                aliases: [],
                type: { kind: 'path-or-stdin' },
                presence: { kind: 'optional' },
                field: ['sources'],
                description: 'A file to merge.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toMatchObject({
      command: {
        commands: [
          {
            commands: [
              {
                arguments: [{ name: 'file', description: 'The file. Use - to read stdin.', acceptedValues: [] }],
                options: [
                  {
                    name: '--input',
                    description: 'A file to merge. Use - to read stdin.',
                    arguments: [{ name: 'sources', acceptedValues: [] }],
                  },
                ],
              },
            ],
          },
        ],
      },
    })
  })

  it('the description of a command that is given the whole of stdin says so', () => {
    expect(
      openCliOf({
        ...CALLS,
        commands: [
          { ...LIST, input: [{ kind: 'stdin', format: 'text', field: ['note'], description: 'The note.', hidden: false }] },
          { ...RECENT, input: [{ kind: 'stdin', format: 'json', field: ['value'], description: 'The value.', hidden: false }] },
        ],
      }),
    ).toMatchObject({
      command: {
        commands: [
          {
            commands: [
              { description: 'Lists calls. Reads stdin: The note.', options: [], arguments: [] },
              { description: 'Lists recent calls. Reads stdin as JSON: The value.', options: [], arguments: [] },
            ],
          },
        ],
      },
    })
  })
})
