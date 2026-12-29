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

  it('an sdk with no report is refused naming its path', () => {
    expect(parseMapping({ ...CALLS_MAPPING, sdk: { package: '@example/calls-sdk', create: 'createCalls' } })).toStrictEqual({
      ok: false,
      error: {
        kind: 'invalid-mapping',
        issues: [{ path: ['sdk', 'report'], message: 'Invalid input: expected object, received undefined' }],
      },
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
            hidden: false,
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
        globals: [
          {
            kind: 'option',
            flag: '--account',
            env: 'CALLS_ACCOUNT',
            field: ['account'],
            type: 'string',
            description: 'The account to read.',
          },
        ],
        commands: [
          {
            ...LIST,
            input: [
              { kind: 'positional', field: ['id'], type: 'string', description: 'The call.', hidden: false },
              { kind: 'option', flag: '--since', field: ['filter', 'since'], type: 'string', description: 'First day.', hidden: false },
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

  it('a global with no kind and an environment global with a flag are each refused naming the path', () => {
    expect(
      parseMapping({
        ...CALLS_MAPPING,
        globals: [
          {
            flag: '--account',
            env: 'CALLS_ACCOUNT',
            field: ['account'],
            type: 'string',
            presence: { kind: 'required' },
            description: 'The account to read.',
          },
          {
            kind: 'environment',
            flag: '--token',
            env: 'CALLS_TOKEN',
            field: ['token'],
            type: 'string',
            presence: { kind: 'required' },
            description: 'The access token.',
          },
        ],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        kind: 'invalid-mapping',
        issues: [
          { path: ['globals', '0', 'kind'], message: "Invalid discriminator value. Expected 'option' | 'switch' | 'environment'" },
          { path: ['globals', '1'], message: 'Unrecognized key: "flag"' },
        ],
      },
    })
  })

  it('a switch with no default or no negation is refused naming the path', () => {
    expect(
      parseMapping({
        ...CALLS_MAPPING,
        globals: [
          {
            kind: 'switch',
            flag: '--verbose',
            env: 'CALLS_VERBOSE',
            field: ['verbose'],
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
                flag: '--details',
                field: ['options', 'details'],
                default: false,
                description: 'Print details.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        kind: 'invalid-mapping',
        issues: [
          { path: ['globals', '0', 'default'], message: 'Invalid input: expected boolean, received undefined' },
          { path: ['commands', '0', 'input', '0', 'negation'], message: 'Invalid input: expected object, received undefined' },
        ],
      },
    })
  })

  it('a command and an input with no hidden are each refused naming the path', () => {
    expect(
      parseMapping({
        ...CALLS_MAPPING,
        commands: [
          {
            words: ['calls', 'list'],
            operation: ['calls', 'list'],
            arguments: [],
            description: 'Lists all calls.',
            input: [
              {
                kind: 'option',
                flag: '--limit',
                field: ['limit'],
                type: 'number',
                presence: { kind: 'optional' },
                description: 'How many calls.',
              },
            ],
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
        issues: [
          { path: ['commands', '0', 'hidden'], message: 'Invalid input: expected boolean, received undefined' },
          { path: ['commands', '0', 'input', '0', 'hidden'], message: 'Invalid input: expected boolean, received undefined' },
        ],
      },
    })
  })

  it('a choice with no words and a choice with a repeated word are each refused naming the path', () => {
    expect(
      parseMapping({
        ...CALLS_MAPPING,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'positional',
                field: ['order'],
                type: { kind: 'choice', values: [] },
                presence: { kind: 'required' },
                description: 'The order.',
                hidden: false,
              },
              {
                kind: 'option',
                flag: '--state',
                field: ['state'],
                type: { kind: 'choice', values: ['open', 'closed', 'open'] },
                presence: { kind: 'required' },
                description: 'Which calls.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        kind: 'invalid-mapping',
        issues: [
          { path: ['commands', '0', 'input', '0', 'type', 'values'], message: 'Too small: expected array to have >=1 items' },
          { path: ['commands', '0', 'input', '1', 'type', 'values'], message: 'A word is listed more than once' },
        ],
      },
    })
  })

  it('a type that is none of the three is refused naming the path and the types there are', () => {
    expect(
      parseMapping({
        ...CALLS_MAPPING,
        commands: [
          {
            ...LIST,
            input: [
              {
                kind: 'positional',
                field: ['id'],
                type: 'boolean',
                presence: { kind: 'required' },
                description: 'The call.',
                hidden: false,
              },
            ],
          },
        ],
      }),
    ).toStrictEqual({
      ok: false,
      error: {
        kind: 'invalid-mapping',
        issues: [
          {
            path: ['commands', '0', 'input', '0', 'type'],
            message: 'Invalid type: expected "string", "number" or a choice with its values',
          },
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
