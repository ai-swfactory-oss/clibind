import { describe, expect, it } from 'vitest'

import { CALLS_MAPPING, LIST } from '../tests/calls'
import { mappingJsonSchema, parseMapping } from './mapping'

describe('the mapping schema', () => {
  it('a mapping with an unknown key is refused naming its path', () => {
    expect(parseMapping({ ...CALLS_MAPPING, commands: [{ ...LIST, alias: 'ls' }] })).toStrictEqual({
      kind: 'invalid-mapping',
      issues: [{ path: ['commands', '0'], message: 'Unrecognized key: "alias"' }],
    })
  })

  it('a mapping read from JSON is the mapping that was written', () => {
    expect(parseMapping(JSON.parse(JSON.stringify(CALLS_MAPPING)))).toStrictEqual({ kind: 'mapping', mapping: CALLS_MAPPING })
  })

  it('the published JSON Schema requires every part of a mapping and accepts no other', () => {
    expect(mappingJsonSchema()).toMatchObject({
      type: 'object',
      required: ['name', 'description', 'sdk', 'globals', 'groups', 'commands'],
      additionalProperties: false,
    })
  })
})
