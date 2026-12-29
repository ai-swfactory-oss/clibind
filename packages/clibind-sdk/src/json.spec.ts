import { describe, expect, it } from 'vitest'

import { compactJson, jsonDocument } from './json'

const DOCUMENT = `{
  "title": "say \\"hi\\"",
  "codes": [
    0,
    -1.5
  ],
  "none": [],
  "empty": {},
  "nested": {
    "set": true,
    "missing": null
  }
}
`

describe('JSON text', () => {
  it('compact JSON is the value on one line with no spaces', () => {
    expect(compactJson({ title: 'say "hi"', codes: [0, -1.5], none: [], empty: {}, nested: { set: true, missing: null } })).toBe(
      '{"title":"say \\"hi\\"","codes":[0,-1.5],"none":[],"empty":{},"nested":{"set":true,"missing":null}}',
    )
  })

  it('a JSON document is indented by two spaces and ends with a newline', () => {
    expect(jsonDocument({ title: 'say "hi"', codes: [0, -1.5], none: [], empty: {}, nested: { set: true, missing: null } })).toBe(DOCUMENT)
  })
})
