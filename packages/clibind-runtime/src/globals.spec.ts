import { beforeAll, describe, expect, it } from 'vitest'

import { type GlobalInputs, readGlobals } from './globals'

const GLOBALS: GlobalInputs = {
  account: { kind: 'option', flag: '--account', env: 'CALLS_ACCOUNT', type: 'string', presence: { kind: 'required' } },
  timeout: { kind: 'option', flag: '--timeout', env: 'CALLS_TIMEOUT', type: 'number', presence: { kind: 'required' } },
}

const DEFAULTED: GlobalInputs = {
  timeout: { kind: 'option', flag: '--timeout', env: 'CALLS_TIMEOUT', type: 'number', presence: { kind: 'defaulted', value: 60 } },
}

const OPTIONAL: GlobalInputs = {
  region: { kind: 'option', flag: '--region', env: 'CALLS_REGION', type: 'string', presence: { kind: 'optional' } },
}

const CHOICE: GlobalInputs = {
  region: {
    kind: 'option',
    flag: '--region',
    env: 'CALLS_REGION',
    type: { kind: 'choice', values: ['north', 'south'] },
    presence: { kind: 'required' },
  },
}

const ENVIRONMENT: GlobalInputs = {
  token: { kind: 'environment', env: 'CALLS_TOKEN', type: 'string', presence: { kind: 'required' } },
}

const SWITCHES: GlobalInputs = {
  verbose: {
    kind: 'switch',
    flag: '--verbose',
    env: 'CALLS_VERBOSE',
    default: false,
    negation: { kind: 'flag', flag: '--quiet' },
  },
}

const ENV = { CALLS_ACCOUNT: 'from-env', CALLS_TIMEOUT: '30' }

describe('the global options', () => {
  it('a global option is read from its flag before the environment', () => {
    expect(readGlobals(GLOBALS, ['numbers', '--account', 'from-flag', 'list'], ENV)).toStrictEqual({
      config: { ok: true, value: { account: 'from-flag', timeout: 30 } },
      rest: ['numbers', 'list'],
    })
  })

  it('a global option whose flag is absent is read from the environment', () => {
    expect(readGlobals(GLOBALS, ['numbers', 'list'], ENV)).toStrictEqual({
      config: { ok: true, value: { account: 'from-env', timeout: 30 } },
      rest: ['numbers', 'list'],
    })
  })

  it('after a double dash a global flag is left to the command', () => {
    expect(readGlobals(GLOBALS, ['get', '--', '--account'], ENV)).toStrictEqual({
      config: { ok: true, value: { account: 'from-env', timeout: 30 } },
      rest: ['get', '--', '--account'],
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
    expect(readGlobals(GLOBALS, argv, env)).toStrictEqual({ config: { ok: false, error }, rest: ['calls'] })
  })
})

describe('a global option that takes one of a list of words', () => {
  let regions: readonly unknown[]

  beforeAll(() => {
    regions = [
      readGlobals(CHOICE, ['--region', 'north'], {}),
      readGlobals(CHOICE, [], { CALLS_REGION: 'south' }),
      readGlobals(CHOICE, ['--region', 'east'], { CALLS_REGION: 'south' }),
      readGlobals(CHOICE, [], { CALLS_REGION: 'North' }),
    ].map(({ config }) => config)
  })

  it('a global with a choice passes a listed word and refuses another from its flag and from the environment', () => {
    expect(regions).toStrictEqual([
      { ok: true, value: { region: 'north' } },
      { ok: true, value: { region: 'south' } },
      { ok: false, error: { kind: 'unlisted-global-option', flag: '--region', values: ['north', 'south'], text: 'east' } },
      { ok: false, error: { kind: 'unlisted-global-option', flag: '--region', values: ['north', 'south'], text: 'North' } },
    ])
  })
})

describe('the global options that may be left out', () => {
  let timeouts: readonly unknown[]

  beforeAll(() => {
    timeouts = [
      readGlobals(DEFAULTED, ['--timeout', '5'], { CALLS_TIMEOUT: '30' }),
      readGlobals(DEFAULTED, [], { CALLS_TIMEOUT: '30' }),
      readGlobals(DEFAULTED, [], {}),
    ].map(({ config }) => config)
  })

  it('a defaulted global is read from its flag, then from the environment, then from its default', () => {
    expect(timeouts).toStrictEqual([
      { ok: true, value: { timeout: 5 } },
      { ok: true, value: { timeout: 30 } },
      { ok: true, value: { timeout: 60 } },
    ])
  })

  it.each([
    { env: {}, region: { kind: 'absent' } },
    { env: { CALLS_REGION: 'north' }, region: { kind: 'given', value: 'north' } },
  ])('an optional global with the environment $env is $region.kind', ({ env, region }) => {
    expect(readGlobals(OPTIONAL, [], env)).toStrictEqual({ config: { ok: true, value: { region } }, rest: [] })
  })
})

describe('a global switch', () => {
  let read: readonly unknown[]

  beforeAll(() => {
    read = [
      readGlobals(SWITCHES, [], {}),
      readGlobals(SWITCHES, [], { CALLS_VERBOSE: '1' }),
      readGlobals(SWITCHES, [], { CALLS_VERBOSE: 'true' }),
      readGlobals(SWITCHES, [], { CALLS_VERBOSE: '0' }),
      readGlobals(SWITCHES, [], { CALLS_VERBOSE: 'false' }),
      readGlobals(SWITCHES, ['--quiet'], { CALLS_VERBOSE: 'true' }),
      readGlobals(SWITCHES, [], { CALLS_VERBOSE: 'yes' }),
    ].map(({ config }) => config)
  })

  it('a global switch leaves the word after it to the command', () => {
    expect(readGlobals(SWITCHES, ['--verbose', 'calls', '--', '--quiet'], {})).toStrictEqual({
      config: { ok: true, value: { verbose: true } },
      rest: ['calls', '--', '--quiet'],
    })
  })

  it('a global switch that is not given is read from its variable, and refuses a value that is not one of the four', () => {
    expect(read).toStrictEqual([
      { ok: true, value: { verbose: false } },
      { ok: true, value: { verbose: true } },
      { ok: true, value: { verbose: true } },
      { ok: true, value: { verbose: false } },
      { ok: true, value: { verbose: false } },
      { ok: true, value: { verbose: false } },
      { ok: false, error: { kind: 'unlisted-variable', env: 'CALLS_VERBOSE', values: ['1', 'true', '0', 'false'] } },
    ])
  })
})

describe('a setting that is read only from the environment', () => {
  it('an environment global is read from its variable', () => {
    expect(readGlobals(ENVIRONMENT, ['calls', '--token', 'typed'], { CALLS_TOKEN: 'from-env' })).toStrictEqual({
      config: { ok: true, value: { token: 'from-env' } },
      rest: ['calls', '--token', 'typed'],
    })
  })
})
