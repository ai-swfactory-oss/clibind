import { describe, expect, it } from 'vitest'

import { failureCodeOf } from './failure-code'

describe('a failure code', () => {
  it.each([1, 125])('failureCodeOf accepts %d', value => {
    expect(failureCodeOf(value)).toStrictEqual({ kind: 'failure-code', failureCode: value })
  })

  it.each([-1, 0, 126, 1.5])('failureCodeOf returns %d as refused', value => {
    expect(failureCodeOf(value)).toStrictEqual({ kind: 'invalid-failure-code', value })
  })
})
