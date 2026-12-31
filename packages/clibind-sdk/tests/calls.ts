import type { CliMapping, CommandMapping } from '../src/mapping'

export const LIST: CommandMapping = {
  words: ['calls', 'list'],
  operation: ['calls', 'list'],
  arguments: [],
  description: 'Lists calls.',
  hidden: false,
  input: [
    {
      kind: 'option',
      flag: '--since',
      field: ['filter', 'since'],
      type: 'string',
      presence: { kind: 'required' },
      description: 'First day.',
      hidden: false,
    },
  ],
  constants: [{ field: ['options', 'details'], value: false }],
  output: 'json',
  exits: { 'not-found': 3 },
}

export const RECENT: CommandMapping = {
  words: ['calls', 'recent'],
  operation: ['calls', 'recent'],
  arguments: [],
  description: 'Lists recent calls.',
  hidden: false,
  input: [
    { kind: 'positional', field: ['account'], type: 'string', presence: { kind: 'required' }, description: 'Whose calls.', hidden: false },
    {
      kind: 'option',
      flag: '--limit',
      field: ['limit'],
      type: 'number',
      presence: { kind: 'defaulted', value: 20 },
      description: 'How many calls.',
      hidden: false,
    },
    {
      kind: 'option',
      flag: '--since',
      field: ['since'],
      type: 'string',
      presence: { kind: 'optional' },
      description: 'First day.',
      hidden: false,
    },
  ],
  constants: [],
  output: 'json',
  exits: {},
}

export const BY_STATE: CommandMapping = {
  words: ['calls', 'by-state'],
  operation: ['calls', 'byState'],
  arguments: [],
  description: 'Lists the calls in one state.',
  hidden: false,
  input: [
    {
      kind: 'option',
      flag: '--state',
      field: ['state'],
      type: { kind: 'choice', values: ['open', 'closed'] },
      presence: { kind: 'defaulted', value: 'open' },
      description: 'Which calls.',
      hidden: false,
    },
  ],
  constants: [],
  output: 'json',
  exits: {},
}

export const CALLS_MAPPING: CliMapping = {
  name: 'calls',
  description: 'Reads phone calls.',
  sdk: { package: '@example/calls-sdk', create: 'createCalls', report: { kind: 'none' } },
  globals: [
    {
      kind: 'option',
      flag: '--account',
      env: 'CALLS_ACCOUNT',
      field: ['account'],
      type: 'string',
      presence: { kind: 'required' },
      description: 'The account to read.',
    },
  ],
  groups: { calls: 'Reads calls.' },
  commands: [
    {
      words: ['calls', 'list'],
      operation: ['calls', 'list'],
      arguments: [],
      description: 'Lists calls.',
      hidden: false,
      input: [
        {
          kind: 'option',
          flag: '--since',
          field: ['filter', 'since'],
          type: 'string',
          presence: { kind: 'required' },
          description: 'First day.',
          hidden: false,
        },
      ],
      constants: [{ field: ['options', 'details'], value: false }],
      output: 'json',
      exits: { 'not-found': 3 },
    },
    {
      words: ['calls', 'get'],
      operation: ['calls', 'get'],
      arguments: ['id', 'options'],
      description: 'Prints one call.',
      hidden: false,
      input: [
        { kind: 'positional', field: ['id'], type: 'string', presence: { kind: 'required' }, description: 'The call.', hidden: false },
      ],
      constants: [{ field: ['options', 'details'], value: true }],
      output: 'json',
      exits: {},
    },
  ],
}
