import { beforeAll, describe, expect, it } from 'vitest'

import { type UsageError, usageMessage } from './usage'

const MESSAGES: readonly { readonly error: UsageError; readonly message: string }[] = [
  {
    error: { kind: 'missing-global-option', flag: '--account', env: 'CALLS_ACCOUNT' },
    message: 'the global option --account is missing: pass --account or set CALLS_ACCOUNT',
  },
  { error: { kind: 'global-option-without-value', flag: '--account' }, message: 'the global option --account needs a value' },
  {
    error: { kind: 'mistyped-global-option', flag: '--timeout', type: 'number', text: 'soon' },
    message: "the global option --timeout takes a number, not 'soon'",
  },
  {
    error: { kind: 'mistyped-variable', env: 'CALLS_TIMEOUT', type: 'number' },
    message: 'the environment variable CALLS_TIMEOUT does not hold a number',
  },
  {
    error: { kind: 'unlisted-variable', env: 'CALLS_REGION', values: ['north', 'south'] },
    message: "the environment variable CALLS_REGION does not hold one of 'north', 'south'",
  },
  { error: { kind: 'missing-option', flag: '--limit' }, message: 'the option --limit is missing' },
  { error: { kind: 'option-without-value', flag: '--limit' }, message: 'the option --limit needs a value' },
  { error: { kind: 'unknown-option', flag: '--verbose' }, message: 'the option --verbose is unknown' },
  {
    error: { kind: 'mistyped-option', flag: '--limit', type: 'number', text: 'five' },
    message: "the option --limit takes a number, not 'five'",
  },
  { error: { kind: 'missing-argument', name: 'account' }, message: 'the argument <account> is missing' },
  {
    error: { kind: 'mistyped-argument', name: 'page', type: 'number', text: 'last' },
    message: "the argument <page> takes a number, not 'last'",
  },
  { error: { kind: 'unexpected-arguments', words: ['call-2', 'call-3'] }, message: "the argument 'call-2 call-3' is unexpected" },
  { error: { kind: 'unknown-command', words: ['numbers', 'delete'] }, message: "no command matches 'numbers delete'" },
]

const VALUES: readonly string[] = ['open', 'closed']

const UNLISTED: readonly UsageError[] = [
  { kind: 'unlisted-global-option', flag: '--region', values: VALUES, text: 'east' },
  { kind: 'unlisted-option', flag: '--state', values: VALUES, text: 'Open' },
  { kind: 'unlisted-argument', name: 'state', values: VALUES, text: 'held' },
]

describe('the message of a word outside a choice', () => {
  let messages: readonly string[]

  beforeAll(() => {
    messages = UNLISTED.map(usageMessage)
  })

  it('the message for a word outside a choice names the input and lists the accepted words', () => {
    expect(messages).toStrictEqual([
      "the global option --region takes one of 'open', 'closed', not 'east'",
      "the option --state takes one of 'open', 'closed', not 'Open'",
      "the argument <state> takes one of 'open', 'closed', not 'held'",
    ])
  })
})

describe('the message of a usage error', () => {
  it('the message for a missing environment global names its variable and no flag', () => {
    expect(usageMessage({ kind: 'missing-variable', env: 'CALLS_TOKEN' })).toBe('the environment variable CALLS_TOKEN is not set')
  })

  it.each(MESSAGES)('the message of $error.kind is: $message', ({ error, message }) => {
    expect(usageMessage(error)).toBe(message)
  })
})
