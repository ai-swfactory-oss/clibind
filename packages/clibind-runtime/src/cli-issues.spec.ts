import { describe, expect, it } from 'vitest'

import { CALLS, LIST } from '../tests/calls'
import { cliIssues } from './cli-issues'

describe('a CLI whose parts do not fit together', () => {
  it('a CLI that is right has no issue', () => {
    expect(cliIssues(CALLS)).toStrictEqual([])
  })

  it.each([
    { flag: '--help', issue: 'the flag --help belongs to the runtime' },
    { flag: '-h', issue: 'the flag -h belongs to the runtime' },
    { flag: '--version', issue: 'the flag --version belongs to the runtime' },
    { flag: '--opencli', issue: 'the flag --opencli belongs to the runtime' },
  ])('a CLI declaring $flag is refused naming the flag', ({ flag, issue }) => {
    expect(
      cliIssues({
        ...CALLS,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'option',
                flag,
                aliases: [],
                env: [],
                field: ['filter', 'since'],
                type: 'string',
                presence: { kind: 'required' },
                description: 'First day.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual([issue])
  })

  it('a json switch spelled like a global option is refused naming the flag', () => {
    expect(
      cliIssues({
        ...CALLS,
        commands: [],
        groups: {},
        jsonSwitch: { kind: 'given', value: { flag: '--account', description: 'Print JSON.' } },
      }),
    ).toStrictEqual(['the globals use the flag --account for both the global account and the json switch'])
  })

  it('a json switch spelled like a flag of a command is accepted', () => {
    expect(
      cliIssues({ ...CALLS, commands: [LIST], jsonSwitch: { kind: 'given', value: { flag: '--since', description: 'Print JSON.' } } }),
    ).toStrictEqual([])
  })

  it('a json switch spelled like a flag of the runtime is refused naming the flag', () => {
    expect(cliIssues({ ...CALLS, jsonSwitch: { kind: 'given', value: { flag: '--opencli', description: 'Print JSON.' } } })).toStrictEqual([
      'the flag --opencli belongs to the runtime',
    ])
  })

  it('a negation spelled like another flag of the command is refused naming both inputs', () => {
    expect(
      cliIssues({
        ...CALLS,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'switch',
                flag: '--color',
                aliases: [],
                field: ['color'],
                default: true,
                negation: { kind: 'flag', flag: '--plain' },
                description: 'Use colours.',
                hidden: false,
              },
              {
                kind: 'switch',
                flag: '--plain',
                aliases: [],
                field: ['plain'],
                default: false,
                negation: { kind: 'none' },
                description: 'Print plain text.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual(["the command 'calls list' uses the flag --plain for both the input color and the input plain"])
  })

  it('a command flag spelled like a global option is accepted', () => {
    expect(
      cliIssues({
        ...CALLS,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'option',
                flag: '--account',
                aliases: [],
                env: [],
                field: ['filter', 'owner'],
                type: 'string',
                presence: { kind: 'optional' },
                description: 'Whose calls.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual([])
  })

  it('an alias spelled like another flag of the same command is refused naming both inputs', () => {
    expect(
      cliIssues({
        ...CALLS,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'option',
                flag: '--owner',
                aliases: [],
                env: [],
                field: ['filter', 'owner'],
                type: 'string',
                presence: { kind: 'optional' },
                description: 'Whose calls.',
                hidden: false,
              },
              {
                kind: 'option',
                flag: '--user',
                aliases: ['--owner'],
                env: [],
                field: ['filter', 'user'],
                type: 'string',
                presence: { kind: 'optional' },
                description: 'Whose calls.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual(["the command 'calls list' uses the flag --owner for both the input filter.owner and the input filter.user"])
  })

  it('a flag used by two globals is refused naming both', () => {
    expect(
      cliIssues({
        ...CALLS,
        globals: [
          ...CALLS.globals,
          {
            kind: 'option',
            flag: '--region',
            aliases: ['--account'],
            env: ['CALLS_REGION'],
            field: ['region'],
            type: 'string',
            presence: { kind: 'optional' },
            description: 'The region.',
          },
        ],
      }),
    ).toStrictEqual(['the globals use the flag --account for both the global account and the global region'])
  })

  it('a list before another positional is refused naming its field', () => {
    expect(
      cliIssues({
        ...CALLS,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'repeated-positional',
                field: ['files'],
                type: 'string',
                presence: { kind: 'required' },
                description: 'The files.',
                hidden: false,
              },
              {
                kind: 'positional',
                field: ['target'],
                type: 'string',
                presence: { kind: 'required' },
                description: 'The folder.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual(["the command 'calls list' takes the remaining words as files, which must be its last positional"])
  })

  it('a required positional after an optional or a defaulted one is refused naming both', () => {
    expect(
      cliIssues({
        ...CALLS,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'positional',
                field: ['since'],
                type: 'string',
                presence: { kind: 'optional' },
                description: 'First day.',
                hidden: false,
              },
              {
                kind: 'positional',
                field: ['until'],
                type: 'string',
                presence: { kind: 'required' },
                description: 'Last day.',
                hidden: false,
              },
              {
                kind: 'positional',
                field: ['page'],
                type: 'number',
                presence: { kind: 'defaulted', value: 1 },
                description: 'The page.',
                hidden: false,
              },
              {
                kind: 'positional',
                field: ['id'],
                type: 'string',
                presence: { kind: 'required' },
                description: 'The call.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual([
      "the command 'calls list' requires the positional until after since, which may be left out",
      "the command 'calls list' requires the positional id after page, which may be left out",
    ])
  })

  it('a group with no description is refused naming the group', () => {
    expect(cliIssues({ ...CALLS, groups: {} })).toStrictEqual(["the group 'calls' has no description"])
  })

  it('a group that holds no command is refused naming the group', () => {
    expect(cliIssues({ ...CALLS, groups: { calls: 'Reads calls.', users: 'Reads users.' } })).toStrictEqual([
      "the group 'users' holds no command",
    ])
  })

  it('two commands with the same words are refused naming the words', () => {
    expect(cliIssues({ ...CALLS, commands: [LIST, { ...LIST, operation: ['calls', 'search'] }] })).toStrictEqual([
      "the command 'calls list' is declared twice",
    ])
  })

  it('two arguments with the same name are refused naming the command and the argument', () => {
    expect(cliIssues({ ...CALLS, commands: [{ ...LIST, arguments: ['id', 'id'] }] })).toStrictEqual([
      "the command 'calls list' names the argument id twice",
    ])
  })

  it('two commands with no words are refused', () => {
    expect(
      cliIssues({ ...CALLS, commands: [...CALLS.commands, { ...LIST, words: [], input: [] }, { ...LIST, words: [], input: [] }] }),
    ).toStrictEqual(['the command with no words is declared twice'])
  })

  it('a command with no words and a positional is refused naming the positional', () => {
    expect(
      cliIssues({
        ...CALLS,
        commands: [
          ...CALLS.commands,
          {
            ...LIST,
            words: [],
            input: [
              {
                kind: 'positional',

                field: ['id'],
                type: 'string',
                presence: { kind: 'optional' },
                description: 'The call.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual(['the command with no words takes the positional id, which a mistyped command would fill'])
  })

  it('a command with no words and a positional that takes the remaining words is refused naming it', () => {
    expect(
      cliIssues({
        ...CALLS,
        commands: [
          ...CALLS.commands,
          {
            ...LIST,
            words: [],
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
    ).toStrictEqual(['the command with no words takes the positional files, which a mistyped command would fill'])
  })

  it('a command with no words and a flag spelled like the json switch is accepted', () => {
    expect(
      cliIssues({
        ...CALLS,
        commands: [{ ...LIST, words: [] }],
        groups: {},
        jsonSwitch: { kind: 'given', value: { flag: '--since', description: 'Print JSON.' } },
      }),
    ).toStrictEqual([])
  })

  it('a command with no words and a flag of a global is refused naming both', () => {
    expect(
      cliIssues({
        ...CALLS,
        commands: [
          ...CALLS.commands,
          {
            ...LIST,
            words: [],
            input: [
              {
                kind: 'option',
                flag: '--account',
                aliases: [],
                env: [],
                field: ['owner'],
                type: 'string',
                presence: { kind: 'optional' },
                description: 'Whose calls.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual(['the command with no words uses the flag --account for both the global account and the input owner'])
  })
})
