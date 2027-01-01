import { describe, expect, it } from 'vitest'

import { signalCodeOf } from './child-ending'

describe('signalCodeOf', () => {
  it('SIGHUP exits 129', () => {
    expect(signalCodeOf('SIGHUP', 9)).toBe(129)
  })

  it('SIGINT exits 130', () => {
    expect(signalCodeOf('SIGINT', 9)).toBe(130)
  })

  it('SIGKILL exits 137', () => {
    expect(signalCodeOf('SIGKILL', 9)).toBe(137)
  })

  it('SIGPIPE exits 141', () => {
    expect(signalCodeOf('SIGPIPE', 9)).toBe(141)
  })

  it('SIGTERM exits 143', () => {
    expect(signalCodeOf('SIGTERM', 9)).toBe(143)
  })
})
