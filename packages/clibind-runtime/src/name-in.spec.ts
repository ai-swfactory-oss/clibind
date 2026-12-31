import { describe, expect, it } from 'vitest'

import { nameIn } from './name-in'

describe('the name of an input', () => {
  it('a field is named by its last word', () => {
    expect(nameIn([{ field: ['filter', 'since'] }, { field: ['limit'] }], ['filter', 'since'])).toBe('since')
  })

  it('two fields with the same last word are named by their whole path', () => {
    expect(nameIn([{ field: ['created', 'since'] }, { field: ['closed', 'since'] }], ['created', 'since'])).toBe('createdSince')
  })
})
