import { describe, expect, it } from 'vitest'

import { readGlobals, readInput } from './read-input'

describe('the input of a command', () => {
  it('the keys above an input are its field, and its type key says what the SDK receives', () => {
    expect(
      readInput(['input'], {
        filter: {
          since: { 'optional-string': { flag: '--since', aliases: ['-s'], description: 'First day.' } },
          state: { choice: { flag: '--state', values: { open: {}, closed: {} }, default: 'open', description: 'Which calls.' } },
        },
        limit: { number: { flag: '--limit', env: 'CALLS_LIMIT', default: 20, hidden: true, description: 'How many calls.' } },
        labels: { strings: { flag: '--label', description: 'The labels.' } },
        missed: { switch: { flag: '--missed', description: 'Only missed calls.' } },
        details: { constant: { value: false } },
        order: { 'constant-word': { newest: {} } },
      }),
    ).toMatchObject({
      items: [
        {
          arguments: [],
          input: [
            {
              kind: 'option',
              flag: '--since',
              aliases: ['-s'],
              env: [],
              field: ['filter', 'since'],
              description: 'First day.',
              hidden: false,
            },
            {
              kind: 'option',
              flag: '--state',
              aliases: [],
              env: [],
              presence: { value: 'open' },
              field: ['filter', 'state'],
              description: 'Which calls.',
              hidden: false,
            },
            {
              kind: 'option',
              flag: '--limit',
              aliases: [],
              env: ['CALLS_LIMIT'],
              presence: { value: 20 },
              field: ['limit'],
              description: 'How many calls.',
              hidden: true,
            },
            { kind: 'repeated-option', flag: '--label', aliases: [], field: ['labels'] },
            {
              kind: 'switch',
              flag: '--missed',
              aliases: [],
              default: false,
              field: ['missed'],
              description: 'Only missed calls.',
              hidden: false,
            },
          ],
          constants: [
            { field: ['details'], value: false },
            { field: ['order'], value: 'newest' },
          ],
        },
      ],
      issues: [],
    })
  })
})

describe('a list', () => {
  it('a list with a position takes the remaining words', () => {
    expect(readInput(['input'], { files: { strings: { position: 1, description: 'The files.', required: true } } })).toMatchObject({
      items: [{ input: [{ kind: 'repeated-positional', field: ['files'], description: 'The files.' }] }],
      issues: [],
    })
  })

  it('a list with a flag and a position is refused', () => {
    expect(readInput(['input'], { files: { strings: { flag: '--file', position: 1, description: 'The files.' } } })).toMatchObject({
      issues: ['input.files: An input has either a flag or a position'],
    })
  })
})

describe('the globals of a CLI', () => {
  it('one with a flag is an option or a switch, and one with only a variable is a setting', () => {
    expect(
      readGlobals({
        account: { string: { flag: '--account', aliases: ['-a'], env: 'CALLS_ACCOUNT', description: 'The account to read.' } },
        auth: { token: { string: { env: 'CALLS_TOKEN', description: 'The token.' } } },
        color: { switch: { flag: '--color', env: 'CALLS_COLOR', default: true, negation: '--no-color', description: 'Use colours.' } },
      }),
    ).toMatchObject({
      items: [
        {
          kind: 'option',
          flag: '--account',
          aliases: ['-a'],
          env: ['CALLS_ACCOUNT'],
          field: ['account'],
          description: 'The account to read.',
        },
        {
          kind: 'environment',
          env: ['CALLS_TOKEN'],
          field: ['auth', 'token'],
          description: 'The token.',
        },
        {
          kind: 'switch',
          flag: '--color',
          aliases: [],
          env: ['CALLS_COLOR'],
          field: ['color'],
          default: true,
          negation: { flag: '--no-color' },
          description: 'Use colours.',
        },
      ],
      issues: [],
    })
  })
})
