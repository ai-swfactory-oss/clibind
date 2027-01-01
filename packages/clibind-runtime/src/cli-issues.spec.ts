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
    ).toStrictEqual(['the global option --account is declared twice'])
  })

  it('a json switch spelled like a flag of a command is refused naming the flag', () => {
    expect(
      cliIssues({ ...CALLS, commands: [LIST], jsonSwitch: { kind: 'given', value: { flag: '--since', description: 'Print JSON.' } } }),
    ).toStrictEqual(["the command 'calls list' declares the flag --since, which is taken"])
  })

  it('a json switch spelled like a flag of the runtime is refused naming the flag', () => {
    expect(cliIssues({ ...CALLS, jsonSwitch: { kind: 'given', value: { flag: '--opencli', description: 'Print JSON.' } } })).toStrictEqual([
      'the flag --opencli belongs to the runtime',
    ])
  })

  it('a negation spelled like another flag of the command is refused naming the flag', () => {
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
                field: ['color'],
                default: true,
                negation: { kind: 'flag', flag: '--plain' },
                description: 'Use colours.',
                hidden: false,
              },
              {
                kind: 'switch',
                flag: '--plain',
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
    ).toStrictEqual(["the command 'calls list' declares the flag --plain, which is taken"])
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
})
