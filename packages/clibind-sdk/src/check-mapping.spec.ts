import { describe, expect, it } from 'vitest'

import { CALLS_MAPPING, LIST } from '../tests/calls'
import { mappingIssues } from './check-mapping'

describe('a mapping that is wrong by itself', () => {
  it('a mapping that is right has no issue', () => {
    expect(mappingIssues(CALLS_MAPPING)).toStrictEqual([])
  })

  it.each([
    {
      code: 0,
      issue: "the command 'calls list' exits 0 for the failure not-found: a code is an integer from 1 to 125",
    },
    {
      code: -1,
      issue: "the command 'calls list' exits -1 for the failure not-found: a code is an integer from 1 to 125",
    },
    {
      code: 126,
      issue: "the command 'calls list' exits 126 for the failure not-found: a code is an integer from 1 to 125",
    },
  ])('an exit code of $code is refused naming the command and the kind', ({ code, issue }) => {
    expect(mappingIssues({ ...CALLS_MAPPING, commands: [{ ...LIST, exits: { 'not-found': code } }] })).toStrictEqual([issue])
  })

  it.each([
    { flag: '--help', issue: 'the flag --help belongs to the runtime' },
    { flag: '-h', issue: 'the flag -h belongs to the runtime' },
    { flag: '--version', issue: 'the flag --version belongs to the runtime' },
    { flag: '--opencli', issue: 'the flag --opencli belongs to the runtime' },
  ])('a mapping declaring $flag is refused naming the flag', ({ flag, issue }) => {
    expect(
      mappingIssues({
        ...CALLS_MAPPING,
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

  it('a field outside the declared arguments is refused naming the command and the field', () => {
    expect(mappingIssues({ ...CALLS_MAPPING, commands: [{ ...LIST, arguments: ['filter'] }] })).toStrictEqual([
      "the command 'calls list' fills the field options.details, which is in none of its arguments filter",
    ])
  })

  it('a default whose type is not the type of its input is refused naming the input', () => {
    expect(
      mappingIssues({
        ...CALLS_MAPPING,
        globals: [
          {
            kind: 'option',
            flag: '--account',
            env: 'CALLS_ACCOUNT',
            field: ['account'],
            type: 'string',
            presence: { kind: 'defaulted', value: 7 },
            description: 'The account to read.',
          },
        ],
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'positional',
                field: ['page'],
                type: 'number',
                presence: { kind: 'defaulted', value: 'first' },
                description: 'The page.',
                hidden: false,
              },
              {
                kind: 'option',
                flag: '--limit',
                field: ['limit'],
                type: 'number',
                presence: { kind: 'defaulted', value: '20' },
                description: 'How many calls.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual([
      'the global option --account has the default 7, which is not a string',
      `the positional page of the command 'calls list' has the default "first", which is not a number`,
      `the option --limit of the command 'calls list' has the default "20", which is not a number`,
    ])
  })

  it('a default that is not one of the words of its choice is refused naming the input', () => {
    expect(
      mappingIssues({
        ...CALLS_MAPPING,
        globals: [
          {
            kind: 'option',
            flag: '--region',
            env: 'CALLS_REGION',
            field: ['region'],
            type: { kind: 'choice', values: ['north', 'south'] },
            presence: { kind: 'defaulted', value: 7 },
            description: 'The region.',
          },
        ],
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'positional',
                field: ['order'],
                type: { kind: 'choice', values: ['up', 'down'] },
                presence: { kind: 'defaulted', value: 'up' },
                description: 'The order.',
                hidden: false,
              },
              {
                kind: 'option',
                flag: '--state',
                field: ['state'],
                type: { kind: 'choice', values: ['open', 'closed'] },
                presence: { kind: 'defaulted', value: 'Open' },
                description: 'Which calls.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual([
      'the global option --region has the default 7, which is not one of its words "north", "south"',
      `the option --state of the command 'calls list' has the default "Open", which is not one of its words "open", "closed"`,
    ])
  })

  it('a switch that is on by default and has no negation is refused naming the switch', () => {
    expect(
      mappingIssues({
        ...CALLS_MAPPING,
        globals: [
          {
            kind: 'switch',
            flag: '--verbose',
            env: 'CALLS_VERBOSE',
            field: ['verbose'],
            default: true,
            negation: { kind: 'none' },
            description: 'Say more.',
          },
        ],
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'switch',
                flag: '--color',
                field: ['color'],
                default: true,
                negation: { kind: 'none' },
                description: 'Use colours.',
                hidden: false,
              },
              {
                kind: 'switch',
                flag: '--missed',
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
    ).toStrictEqual([
      'the global switch --verbose is on by default and has no negation to turn it off',
      "the switch --color of the command 'calls list' is on by default and has no negation to turn it off",
    ])
  })

  it('a negation spelled like another flag of the command is refused naming the flag', () => {
    expect(
      mappingIssues({
        ...CALLS_MAPPING,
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
      mappingIssues({
        ...CALLS_MAPPING,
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

  it('a hidden input that is required is refused naming the input', () => {
    expect(
      mappingIssues({
        ...CALLS_MAPPING,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'positional',
                field: ['id'],
                type: 'string',
                presence: { kind: 'required' },
                description: 'The call.',
                hidden: true,
              },
              {
                kind: 'option',
                flag: '--limit',
                field: ['limit'],
                type: 'number',
                presence: { kind: 'optional' },
                description: 'How many calls.',
                hidden: true,
              },
              {
                kind: 'option',
                flag: '--since',
                field: ['since'],
                type: 'string',
                presence: { kind: 'required' },
                description: 'First day.',
                hidden: true,
              },
              {
                kind: 'switch',
                flag: '--missed',
                field: ['missed'],
                default: false,
                negation: { kind: 'none' },
                description: 'Only missed calls.',
                hidden: true,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual([
      "the positional id of the command 'calls list' is required, so it cannot be hidden",
      "the option --since of the command 'calls list' is required, so it cannot be hidden",
    ])
  })

  it('a group with no description is refused naming the group', () => {
    expect(mappingIssues({ ...CALLS_MAPPING, groups: {} })).toStrictEqual(["the group 'calls' has no description"])
  })
})
