import { beforeAll, describe, expect, it } from 'vitest'

import { type GlobalInputs, readGlobals } from './globals'

const GLOBALS: GlobalInputs = {
  account: { flag: '--account', env: 'CALLS_ACCOUNT', type: 'string', presence: { kind: 'required' } },
  timeout: { flag: '--timeout', env: 'CALLS_TIMEOUT', type: 'number', presence: { kind: 'required' } },
}

const DEFAULTED: GlobalInputs = {
  timeout: { flag: '--timeout', env: 'CALLS_TIMEOUT', type: 'number', presence: { kind: 'defaulted', value: 60 } },
}

const OPTIONAL: GlobalInputs = {
  region: { flag: '--region', env: 'CALLS_REGION', type: 'string', presence: { kind: 'optional' } },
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

describe('the global options that may be left out', () => {
  let timeouts: readonly unknown[]

  beforeAll(() => {
    timeouts = [
      readGlobals(DEFAULTED, ['--timeout', '5'], { CALLS_TIMEOUT: '30' }),
      readGlobals(DEFAULTED, [], { CALLS_TIMEOUT: '30' }),
      readGlobals(DEFAULTED, [], {}),
    ]
  })

  it('a defaulted global is read from its flag, then from the environment, then from its default', () => {
    expect(timeouts).toStrictEqual([
      { ok: true, value: { config: { timeout: 5 }, rest: [] } },
      { ok: true, value: { config: { timeout: 30 }, rest: [] } },
      { ok: true, value: { config: { timeout: 60 }, rest: [] } },
    ])
  })

  it.each([
    { env: {}, region: { kind: 'absent' } },
    { env: { CALLS_REGION: 'north' }, region: { kind: 'given', value: 'north' } },
  ])('an optional global with the environment $env is $region.kind', ({ env, region }) => {
    expect(readGlobals(OPTIONAL, [], env)).toStrictEqual({ ok: true, value: { config: { region }, rest: [] } })
  })
})
