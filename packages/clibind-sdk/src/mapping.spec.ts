import { beforeAll, describe, expect, it } from 'vitest'

import { CALLS_MAPPING, LIST } from '../tests/calls'
import { mappingJsonSchema, parseMapping } from './mapping'

describe('the mapping schema', () => {
  let written: unknown

  beforeAll(() => {
    written = JSON.parse(JSON.stringify(CALLS_MAPPING))
  })

  it('a mapping with an unknown key is refused naming its path', () => {
    expect(parseMapping({ ...CALLS_MAPPING, commands: [{ ...LIST, alias: 'ls' }] })).toStrictEqual({
      ok: false,
      error: { kind: 'invalid-mapping', issues: [{ path: ['commands', '0'], message: 'Unrecognized key: "alias"' }] },
    })
  })

  it('a command with no arguments key is refused naming its path', () => {
    expect(
      parseMapping({
        ...CALLS_MAPPING,
        commands: [
          {
            words: ['calls', 'list'],
            operation: ['calls', 'list'],
            description: 'Lists calls.',
            input: [],
            constants: [],
            output: 'json',
            exits: {},
          },
        ],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        kind: 'invalid-mapping',
        issues: [{ path: ['commands', '0', 'arguments'], message: 'Invalid input: expected array, received undefined' }],
      },
    })
  })

  it('a positional, an option and a global with no presence are each refused naming the path', () => {
    expect(
      parseMapping({
        ...CALLS_MAPPING,
        globals: [{ flag: '--account', env: 'CALLS_ACCOUNT', field: ['account'], type: 'string', description: 'The account to read.' }],
        commands: [
          {
            ...LIST,
            input: [
              { kind: 'positional', field: ['id'], type: 'string', description: 'The call.' },
              { kind: 'option', flag: '--since', field: ['filter', 'since'], type: 'string', description: 'First day.' },
            ],
          },
        ],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        kind: 'invalid-mapping',
        issues: [
          { path: ['globals', '0', 'presence'], message: 'Invalid input: expected object, received undefined' },
          { path: ['commands', '0', 'input', '0', 'presence'], message: 'Invalid input: expected object, received undefined' },
          { path: ['commands', '0', 'input', '1', 'presence'], message: 'Invalid input: expected object, received undefined' },
        ],
      },
    })
  })

  it('a mapping read from JSON is the mapping that was written', () => {
    expect(parseMapping(written)).toStrictEqual({ ok: true, value: CALLS_MAPPING })
  })

  it('the published JSON Schema requires every part of a mapping and accepts no other', () => {
    expect(mappingJsonSchema()).toMatchObject({
      type: 'object',
      required: ['name', 'description', 'sdk', 'globals', 'groups', 'commands'],
      additionalProperties: false,
    })
  })
})
