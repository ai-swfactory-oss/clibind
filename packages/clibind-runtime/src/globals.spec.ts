import { describe, expect, it } from 'vitest'

import { type GlobalInputs, readGlobals } from './globals'

const GLOBALS: GlobalInputs = {
  account: {
    kind: 'option',
    flag: '--account',
    aliases: [],
    env: ['CALLS_ACCOUNT'],
    type: 'string',
    presence: { kind: 'required' },
  },
  timeout: {
    kind: 'option',
    flag: '--timeout',
    aliases: [],
    env: ['CALLS_TIMEOUT'],
    type: 'number',
    presence: { kind: 'required' },
  },
}

const DEFAULTED: GlobalInputs = {
  timeout: {
    kind: 'option',
    flag: '--timeout',
    aliases: [],
    env: ['CALLS_TIMEOUT'],
    type: 'number',
    presence: { kind: 'defaulted', value: 60 },
  },
}

const OPTIONAL: GlobalInputs = {
  region: { kind: 'option', flag: '--region', aliases: [], env: ['CALLS_REGION'], type: 'string', presence: { kind: 'optional' } },
}

const CHOICE: GlobalInputs = {
  region: {
    kind: 'option',
    flag: '--region',
    aliases: [],
    env: ['CALLS_REGION'],
    type: { kind: 'choice', values: ['north', 'south'] },
    presence: { kind: 'required' },
  },
}

const ENVIRONMENT: GlobalInputs = {
  token: { kind: 'environment', env: ['CALLS_TOKEN'], type: 'string', presence: { kind: 'required' } },
}

const SWITCHES: GlobalInputs = {
  verbose: {
    kind: 'switch',
    flag: '--verbose',
    aliases: [],
    env: ['CALLS_VERBOSE'],
    default: false,
    negation: { kind: 'flag', flag: '--quiet' },
  },
}

const ENV = { CALLS_ACCOUNT: 'from-env', CALLS_TIMEOUT: '30' }

describe('the global options', () => {
  it('a global option is read from its flag before the environment', () => {
    expect(readGlobals(GLOBALS, ['--account', 'from-flag', 'numbers', 'list'], ENV, [])).toStrictEqual({
      config: { ok: true, value: { account: 'from-flag', timeout: 30 } },
      rest: ['numbers', 'list'],
    })
  })

  it('a global option whose flag is absent is read from the environment', () => {
    expect(readGlobals(GLOBALS, ['numbers', 'list'], ENV, [])).toStrictEqual({
      config: { ok: true, value: { account: 'from-env', timeout: 30 } },
      rest: ['numbers', 'list'],
    })
  })

  it('a global flag after the first command word is left to the command', () => {
    expect(readGlobals(GLOBALS, ['--timeout', '5', 'numbers', '--account', 'acme', 'list'], ENV, [])).toStrictEqual({
      config: { ok: true, value: { account: 'from-env', timeout: 5 } },
      rest: ['numbers', '--account', 'acme', 'list'],
    })
  })

  it('a word that is no global flag ends the global options', () => {
    expect(readGlobals(GLOBALS, ['--unknown', '--account', 'acme'], ENV, [])).toStrictEqual({
      config: { ok: true, value: { account: 'from-env', timeout: 30 } },
      rest: ['--unknown', '--account', 'acme'],
    })
  })

  it('after a double dash a global flag is left to the command', () => {
    expect(readGlobals(GLOBALS, ['get', '--', '--account'], ENV, [])).toStrictEqual({
      config: { ok: true, value: { account: 'from-env', timeout: 30 } },
      rest: ['get', '--', '--account'],
    })
  })

  it('a required global option found in neither its flag nor its variable is refused as missing', () => {
    expect(readGlobals(GLOBALS, ['calls'], { CALLS_TIMEOUT: '30' }, [])).toStrictEqual({
      config: { ok: false, error: { kind: 'missing-global-option', flag: '--account', env: ['CALLS_ACCOUNT'] } },
      rest: ['calls'],
    })
  })

  it('a global option whose variable holds a wrong value is refused naming the variable and not the value', () => {
    expect(readGlobals(GLOBALS, ['calls'], { CALLS_ACCOUNT: 'acme', CALLS_TIMEOUT: 'soon' }, [])).toStrictEqual({
      config: { ok: false, error: { kind: 'mistyped-variable', env: 'CALLS_TIMEOUT', type: 'number' } },
      rest: ['calls'],
    })
  })

  it('a number global option whose flag is given a word is refused as mistyped', () => {
    expect(readGlobals(GLOBALS, ['--timeout', 'soon', 'calls'], { CALLS_ACCOUNT: 'acme', CALLS_TIMEOUT: '30' }, [])).toStrictEqual({
      config: {
        ok: false,
        error: { kind: 'mistyped-global-option', flag: '--timeout', type: 'number', text: { kind: 'given', value: 'soon' } },
      },
      rest: ['calls'],
    })
  })

  it('a global option at the end of the words is refused as without a value', () => {
    expect(readGlobals(GLOBALS, ['--account'], ENV, [])).toStrictEqual({
      config: { ok: false, error: { kind: 'global-option-without-value', flag: '--account' } },
      rest: [],
    })
  })
})

describe('a global option that takes one of a list of words', () => {
  it('a global with a choice passes a listed word from its flag', () => {
    expect(readGlobals(CHOICE, ['--region', 'north'], {}, [])).toStrictEqual({ config: { ok: true, value: { region: 'north' } }, rest: [] })
  })

  it('a global with a choice passes a listed word from the environment', () => {
    expect(readGlobals(CHOICE, [], { CALLS_REGION: 'south' }, [])).toStrictEqual({
      config: { ok: true, value: { region: 'south' } },
      rest: [],
    })
  })

  it('a global with a choice refuses another word from its flag, also when its variable holds a listed one', () => {
    expect(readGlobals(CHOICE, ['--region', 'east'], { CALLS_REGION: 'south' }, [])).toStrictEqual({
      config: {
        ok: false,
        error: { kind: 'unlisted-global-option', flag: '--region', values: ['north', 'south'], text: { kind: 'given', value: 'east' } },
      },
      rest: [],
    })
  })

  it('a global with a choice refuses a word from the environment that differs only in its case', () => {
    expect(readGlobals(CHOICE, [], { CALLS_REGION: 'North' }, [])).toStrictEqual({
      config: { ok: false, error: { kind: 'unlisted-variable', env: 'CALLS_REGION', values: ['north', 'south'] } },
      rest: [],
    })
  })
})

describe('the global options that may be left out', () => {
  it('a defaulted global is read from its flag before the environment', () => {
    expect(readGlobals(DEFAULTED, ['--timeout', '5'], { CALLS_TIMEOUT: '30' }, [])).toStrictEqual({
      config: { ok: true, value: { timeout: 5 } },
      rest: [],
    })
  })

  it('a defaulted global whose flag is absent is read from the environment', () => {
    expect(readGlobals(DEFAULTED, [], { CALLS_TIMEOUT: '30' }, [])).toStrictEqual({
      config: { ok: true, value: { timeout: 30 } },
      rest: [],
    })
  })

  it('a defaulted global found in neither its flag nor its variable holds its default', () => {
    expect(readGlobals(DEFAULTED, [], {}, [])).toStrictEqual({ config: { ok: true, value: { timeout: 60 } }, rest: [] })
  })

  it('an optional global found in neither its flag nor its variable is absent', () => {
    expect(readGlobals(OPTIONAL, [], {}, [])).toStrictEqual({ config: { ok: true, value: { region: { kind: 'absent' } } }, rest: [] })
  })

  it('an optional global whose variable is set is given with its value', () => {
    expect(readGlobals(OPTIONAL, [], { CALLS_REGION: 'north' }, [])).toStrictEqual({
      config: { ok: true, value: { region: { kind: 'given', value: 'north' } } },
      rest: [],
    })
  })
})

describe('a global switch', () => {
  it('a global switch leaves the word after it to the command', () => {
    expect(readGlobals(SWITCHES, ['--verbose', 'calls', '--', '--quiet'], {}, [])).toStrictEqual({
      config: { ok: true, value: { verbose: true } },
      rest: ['calls', '--', '--quiet'],
    })
  })

  it('a global switch found in neither its flags nor its variable holds its default', () => {
    expect(readGlobals(SWITCHES, [], {}, [])).toStrictEqual({ config: { ok: true, value: { verbose: false } }, rest: [] })
  })

  it.each(['1', 'true'])('a global switch whose variable holds %s is on', text => {
    expect(readGlobals(SWITCHES, [], { CALLS_VERBOSE: text }, [])).toStrictEqual({
      config: { ok: true, value: { verbose: true } },
      rest: [],
    })
  })

  it.each(['0', 'false'])('a global switch whose variable holds %s is off', text => {
    expect(readGlobals(SWITCHES, [], { CALLS_VERBOSE: text }, [])).toStrictEqual({
      config: { ok: true, value: { verbose: false } },
      rest: [],
    })
  })

  it('a global switch whose variable is blank holds its default', () => {
    expect(readGlobals(SWITCHES, [], { CALLS_VERBOSE: '' }, [])).toStrictEqual({
      config: { ok: true, value: { verbose: false } },
      rest: [],
    })
  })

  it('a number global option given a word is refused naming its flag and the word', () => {
    expect(readGlobals(DEFAULTED, ['--timeout', 'soon'], {}, [])).toStrictEqual({
      config: {
        ok: false,
        error: { kind: 'mistyped-global-option', flag: '--timeout', type: 'number', text: { kind: 'given', value: 'soon' } },
      },
      rest: [],
    })
  })

  it('the negation of a global switch wins over its variable', () => {
    expect(readGlobals(SWITCHES, ['--quiet'], { CALLS_VERBOSE: 'true' }, [])).toStrictEqual({
      config: { ok: true, value: { verbose: false } },
      rest: [],
    })
  })

  it('a global switch refuses a variable that holds none of the four accepted words', () => {
    expect(readGlobals(SWITCHES, [], { CALLS_VERBOSE: 'yes' }, [])).toStrictEqual({
      config: { ok: false, error: { kind: 'unlisted-variable', env: 'CALLS_VERBOSE', values: ['1', 'true', '0', 'false'] } },
      rest: [],
    })
  })
})

describe('a setting that is read only from the environment', () => {
  it('an environment global whose variable is blank is refused as missing', () => {
    expect(readGlobals(ENVIRONMENT, [], { CALLS_TOKEN: ' ' }, [])).toStrictEqual({
      config: { ok: false, error: { kind: 'missing-variable', env: ['CALLS_TOKEN'] } },
      rest: [],
    })
  })

  it('an environment global is read from its variable', () => {
    expect(readGlobals(ENVIRONMENT, ['calls', '--token', 'typed'], { CALLS_TOKEN: 'from-env' }, [])).toStrictEqual({
      config: { ok: true, value: { token: 'from-env' } },
      rest: ['calls', '--token', 'typed'],
    })
  })
})

const SEVERAL: GlobalInputs = {
  limit: {
    kind: 'option',
    flag: '--limit',
    aliases: [],
    env: ['CALLS_LIMIT', 'LIMIT'],
    type: 'number',
    presence: { kind: 'required' },
  },
}

const SEVERAL_SWITCH: GlobalInputs = {
  color: {
    kind: 'switch',
    flag: '--color',
    aliases: [],
    env: ['CALLS_COLOR', 'COLOR'],
    default: false,
    negation: { kind: 'none' },
  },
}

describe('a global that names several variables', () => {
  it('a global option is read from the first of its variables that is not blank', () => {
    expect(readGlobals(SEVERAL, [], { CALLS_LIMIT: '', LIMIT: '5' }, [])).toStrictEqual({
      config: { ok: true, value: { limit: 5 } },
      rest: [],
    })
  })

  it('a global option prefers the first of its variables', () => {
    expect(readGlobals(SEVERAL, [], { LIMIT: '5', CALLS_LIMIT: '7' }, [])).toStrictEqual({
      config: { ok: true, value: { limit: 7 } },
      rest: [],
    })
  })

  it('a wrong value is refused naming the variable it came from', () => {
    expect(readGlobals(SEVERAL, [], { LIMIT: 'many' }, [])).toStrictEqual({
      config: { ok: false, error: { kind: 'mistyped-variable', env: 'LIMIT', type: 'number' } },
      rest: [],
    })
  })

  it('a global switch is read from the second variable when the first is not set', () => {
    expect(readGlobals(SEVERAL_SWITCH, [], { COLOR: 'true' }, [])).toStrictEqual({ config: { ok: true, value: { color: true } }, rest: [] })
  })
})

const SHORT: GlobalInputs = {
  region: {
    kind: 'option',
    flag: '--region',
    aliases: ['-r'],
    env: ['CALLS_REGION'],
    type: 'string',
    presence: { kind: 'required' },
  },
}

describe('the flags of a global', () => {
  it('a global option is read from its alias', () => {
    expect(readGlobals(SHORT, ['-r', 'north', 'calls'], {}, [])).toStrictEqual({
      config: { ok: true, value: { region: 'north' } },
      rest: ['calls'],
    })
  })

  it('a global option is read from the value after an equals sign', () => {
    expect(readGlobals(SHORT, ['--region=north', 'calls'], {}, [])).toStrictEqual({
      config: { ok: true, value: { region: 'north' } },
      rest: ['calls'],
    })
  })

  it('a global option is read from the value after an equals sign of its alias', () => {
    expect(readGlobals(SHORT, ['-r=north', 'calls'], {}, [])).toStrictEqual({
      config: { ok: true, value: { region: 'north' } },
      rest: ['calls'],
    })
  })

  it('a global option with a variable and a blank flag value is read from its variable', () => {
    expect(readGlobals(SHORT, ['--region='], { CALLS_REGION: 'south' }, [])).toStrictEqual({
      config: { ok: true, value: { region: 'south' } },
      rest: [],
    })
  })

  it('after a double dash a global flag with an equals sign is left to the command', () => {
    expect(readGlobals(SHORT, ['--', '--region=north'], { CALLS_REGION: 'south' }, [])).toStrictEqual({
      config: { ok: true, value: { region: 'south' } },
      rest: ['--', '--region=north'],
    })
  })

  it('a global option given twice is refused naming its flag', () => {
    expect(readGlobals(SHORT, ['--region', 'north', '-r=north', 'calls'], {}, [])).toStrictEqual({
      config: { ok: false, error: { kind: 'global-option-given-twice', flag: '--region' } },
      rest: ['calls'],
    })
  })

  it('a global switch given a value is refused naming the switch', () => {
    expect(readGlobals(SWITCHES, ['--quiet=1', 'calls'], {}, [])).toStrictEqual({
      config: { ok: false, error: { kind: 'global-switch-with-value', flag: '--verbose' } },
      rest: ['calls'],
    })
  })
})
