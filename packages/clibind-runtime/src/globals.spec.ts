import { describe, expect, it } from 'vitest'

import { type GlobalInputs, readGlobals } from './globals'

const GLOBALS: GlobalInputs = {
  account: { flag: '--account', env: 'CALLS_ACCOUNT', type: 'string' },
  timeout: { flag: '--timeout', env: 'CALLS_TIMEOUT', type: 'number' },
}

const ENV = { CALLS_ACCOUNT: 'from-env', CALLS_TIMEOUT: '30' }

describe('the global options', () => {
  it('a global option is read from its flag before the environment', () => {
    expect(readGlobals(GLOBALS, ['numbers', '--account', 'from-flag', 'list'], ENV)).toStrictEqual({
      ok: true,
      value: { config: { account: 'from-flag', timeout: 30 }, rest: ['numbers', 'list'] },
    })
  })

  it('a global option whose flag is absent is read from the environment', () => {
    expect(readGlobals(GLOBALS, ['numbers', 'list'], ENV)).toStrictEqual({
      ok: true,
      value: { config: { account: 'from-env', timeout: 30 }, rest: ['numbers', 'list'] },
    })
  })

  it('after a double dash a global flag is left to the command', () => {
    expect(readGlobals(GLOBALS, ['get', '--', '--account'], ENV)).toStrictEqual({
      ok: true,
      value: { config: { account: 'from-env', timeout: 30 }, rest: ['get', '--', '--account'] },
    })
  })

  it.each([
    { argv: ['calls'], env: { CALLS_TIMEOUT: '30' }, error: { kind: 'missing-global-option', flag: '--account', env: 'CALLS_ACCOUNT' } },
    {
      argv: ['calls'],
      env: { CALLS_ACCOUNT: 'acme', CALLS_TIMEOUT: 'soon' },
      error: { kind: 'mistyped-global-option', flag: '--timeout', type: 'number', text: 'soon' },
    },
    { argv: ['calls', '--account'], env: ENV, error: { kind: 'global-option-without-value', flag: '--account' } },
  ])('a global option that does not fit is refused as $error.kind', ({ argv, env, error }) => {
    expect(readGlobals(GLOBALS, argv, env)).toStrictEqual({ ok: false, error })
  })
})
