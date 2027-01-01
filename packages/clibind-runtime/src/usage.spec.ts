import { describe, expect, it } from 'vitest'

import { usageMessage } from './usage'

describe('the message of a word outside a choice', () => {
  it('the message for a global option outside its choice names its flag and lists the accepted words', () => {
    expect(
      usageMessage({
        kind: 'unlisted-global-option',
        flag: '--region',
        values: ['open', 'closed'],
        text: { kind: 'given', value: 'east' },
      }),
    ).toBe("the global option --region takes one of 'open', 'closed', not 'east'")
  })

  it('the message for an option outside its choice names its flag and lists the accepted words', () => {
    expect(
      usageMessage({ kind: 'unlisted-option', flag: '--state', values: ['open', 'closed'], text: { kind: 'given', value: 'Open' } }),
    ).toBe("the option --state takes one of 'open', 'closed', not 'Open'")
  })

  it('the message for an argument outside its choice names it and lists the accepted words', () => {
    expect(
      usageMessage({ kind: 'unlisted-argument', name: 'state', values: ['open', 'closed'], text: { kind: 'given', value: 'held' } }),
    ).toBe("the argument <state> takes one of 'open', 'closed', not 'held'")
  })
})

describe('the message of a usage error', () => {
  it('the message for no command says that none is given', () => {
    expect(usageMessage({ kind: 'missing-command', words: [] })).toBe('no command is given')
  })

  it('the message for the words of a group alone names them', () => {
    expect(usageMessage({ kind: 'missing-command', words: ['calls'] })).toBe("no command is given after 'calls'")
  })

  it('the message for a missing environment global names its variable and no flag', () => {
    expect(usageMessage({ kind: 'missing-variable', env: ['CALLS_TOKEN'] })).toBe('the environment variable CALLS_TOKEN is not set')
  })

  it('the message for a missing global option names its flag and its variable', () => {
    expect(usageMessage({ kind: 'missing-global-option', flag: '--account', env: ['CALLS_ACCOUNT'] })).toBe(
      'the global option --account is missing: pass --account or set CALLS_ACCOUNT',
    )
  })

  it('the message for a global option after the command says where to put it', () => {
    expect(usageMessage({ kind: 'misplaced-global-option', word: '--account' })).toBe(
      '--account is a global option: put it before the command and its options',
    )
  })

  it('the message for a global option without a value names its flag', () => {
    expect(usageMessage({ kind: 'global-option-without-value', flag: '--account' })).toBe('the global option --account needs a value')
  })

  it('the message for a mistyped global option names its flag, its type and the word', () => {
    expect(
      usageMessage({ kind: 'mistyped-global-option', flag: '--timeout', type: 'number', text: { kind: 'given', value: 'soon' } }),
    ).toBe("the global option --timeout takes a number, not 'soon'")
  })

  it('the message for a mistyped variable names the variable and not its value', () => {
    expect(usageMessage({ kind: 'mistyped-variable', env: 'CALLS_TIMEOUT', type: 'number' })).toBe(
      'the environment variable CALLS_TIMEOUT does not hold a number',
    )
  })

  it('the message for a variable outside a choice lists the accepted words and not its value', () => {
    expect(usageMessage({ kind: 'unlisted-variable', env: 'CALLS_REGION', values: ['north', 'south'] })).toBe(
      "the environment variable CALLS_REGION does not hold one of 'north', 'south'",
    )
  })

  it('the message for a missing option names its flag and every variable', () => {
    expect(usageMessage({ kind: 'unset-option', flag: '--region', env: ['CALLS_REGION', 'REGION'] })).toBe(
      'the option --region is missing: pass --region or set CALLS_REGION or REGION',
    )
  })

  it('the message for a missing environment global names every variable', () => {
    expect(usageMessage({ kind: 'missing-variable', env: ['CALLS_TOKEN', 'TOKEN'] })).toBe(
      'the environment variable CALLS_TOKEN or TOKEN is not set',
    )
  })

  it('the message for a missing option that names a variable says how to give it', () => {
    expect(usageMessage({ kind: 'unset-option', flag: '--region', env: ['CALLS_REGION'] })).toBe(
      'the option --region is missing: pass --region or set CALLS_REGION',
    )
  })

  it('the message for a missing option names its flag', () => {
    expect(usageMessage({ kind: 'missing-option', flag: '--limit' })).toBe('the option --limit is missing')
  })

  it('the message for an option without a value names its flag', () => {
    expect(usageMessage({ kind: 'option-without-value', flag: '--limit' })).toBe('the option --limit needs a value')
  })

  it('the message for an option given twice names its flag', () => {
    expect(usageMessage({ kind: 'option-given-twice', flag: '--limit' })).toBe('the option --limit is given more than once')
  })

  it('the message for a global option given twice names its flag', () => {
    expect(usageMessage({ kind: 'global-option-given-twice', flag: '--account' })).toBe(
      'the global option --account is given more than once',
    )
  })

  it('the message for a switch given a value names the switch', () => {
    expect(usageMessage({ kind: 'switch-with-value', flag: '--missed' })).toBe('the switch --missed takes no value')
  })

  it('the message for a global switch given a value names the switch', () => {
    expect(usageMessage({ kind: 'global-switch-with-value', flag: '--verbose' })).toBe('the global switch --verbose takes no value')
  })

  it('the message for an unknown option names its flag', () => {
    expect(usageMessage({ kind: 'unknown-option', flag: { kind: 'given', value: '--verbose' } })).toBe('the option --verbose is unknown')
  })

  it('the message for a mistyped option names its flag, its type and the word', () => {
    expect(usageMessage({ kind: 'mistyped-option', flag: '--limit', type: 'number', text: { kind: 'given', value: 'five' } })).toBe(
      "the option --limit takes a number, not 'five'",
    )
  })

  it('the message for a missing argument names it', () => {
    expect(usageMessage({ kind: 'missing-argument', name: 'account' })).toBe('the argument <account> is missing')
  })

  it('the message for a mistyped argument names it, its type and the word', () => {
    expect(usageMessage({ kind: 'mistyped-argument', name: 'page', type: 'number', text: { kind: 'given', value: 'last' } })).toBe(
      "the argument <page> takes a number, not 'last'",
    )
  })

  it('the message for an argument too many names the command and counts', () => {
    expect(usageMessage({ kind: 'unexpected-arguments', command: ['key', 'set'], takes: 1, given: 2 })).toBe(
      "the command 'key set' takes 1 argument, but 2 are given",
    )
  })

  it('an argument for a command that takes none', () => {
    expect(usageMessage({ kind: 'unexpected-arguments', command: ['mirror'], takes: 0, given: 1 })).toBe(
      "the command 'mirror' takes no arguments, but 1 is given",
    )
  })

  it('arguments too many for a command that takes several', () => {
    expect(usageMessage({ kind: 'unexpected-arguments', command: ['copy'], takes: 2, given: 4 })).toBe(
      "the command 'copy' takes 2 arguments, but 4 are given",
    )
  })

  it('an argument for the command with no words', () => {
    expect(usageMessage({ kind: 'unexpected-arguments', command: [], takes: 0, given: 1 })).toBe(
      'this command takes no arguments, but 1 is given',
    )
  })

  it('the message for an option before a command names the option and the command', () => {
    expect(usageMessage({ kind: 'option-before-command', flag: '--key', words: ['notes', 'add'] })).toBe(
      "--key is given before 'notes add': put the command first, then its own options",
    )
  })

  it('the message for an unknown command names its words', () => {
    expect(usageMessage({ kind: 'unknown-command', words: ['numbers'], word: { kind: 'given', value: 'delete' } })).toBe(
      "no command matches 'numbers delete'",
    )
  })
})
