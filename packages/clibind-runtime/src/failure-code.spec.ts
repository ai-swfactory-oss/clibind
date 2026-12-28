import { describe, expect, it } from 'vitest'

import { failureCodeOf } from './failure-code'

describe('a failure code', () => {
  it('failureCodeOf accepts 1 and 125 and returns -1, 0, 126, 1.5 and NaN as refused', () => {
    expect([1, 125, -1, 0, 126, 1.5, Number.NaN].map(failureCodeOf)).toStrictEqual([
      { kind: 'failure-code', failureCode: 1 },
      { kind: 'failure-code', failureCode: 125 },
      { kind: 'invalid-failure-code', value: -1 },
      { kind: 'invalid-failure-code', value: 0 },
      { kind: 'invalid-failure-code', value: 126 },
      { kind: 'invalid-failure-code', value: 1.5 },
      { kind: 'invalid-failure-code', value: Number.NaN },
    ])
  })
})
