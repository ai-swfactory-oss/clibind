import { describe, expect, it } from 'vitest'

import { compactJson } from './json'

describe('JSON text', () => {
  it('compact JSON is the value on one line with no spaces', () => {
    expect(compactJson({ title: 'say "hi"', codes: [0, -1.5], none: [], empty: {}, nested: { set: true, missing: null } })).toBe(
      '{"title":"say \\"hi\\"","codes":[0,-1.5],"none":[],"empty":{},"nested":{"set":true,"missing":null}}',
    )
  })
})
