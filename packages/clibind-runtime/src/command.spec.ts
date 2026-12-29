import { beforeAll, describe, expect, it } from 'vitest'

import { type Command, command } from './command'

describe('a command', () => {
  let list: Command<string>
  let refusals: readonly unknown[]

  beforeAll(() => {
    list = command(
      {
        words: ['calls', 'list'],
        input: {
          account: { kind: 'positional', type: 'string' },
          limit: { kind: 'option', flag: '--limit', type: 'number' },
          missed: { kind: 'switch', flag: '--missed' },
        },
        output: 'json',
        exits: [],
      },
      (_: string, input) => Promise.resolve({ ok: true, value: input }),
    )
    refusals = [list.prepare(['acme']), list.prepare(['acme', '--limit', '5', '--verbose']), list.prepare(['acme', '--limit', 'five'])]
  })

  it('a missing option, an unknown option and a value of the wrong type are each a failure with its own kind', () => {
    expect(refusals).toStrictEqual([
      { ok: false, error: { kind: 'missing-option', flag: '--limit' } },
      { ok: false, error: { kind: 'unknown-option', flag: '--verbose' } },
      { ok: false, error: { kind: 'mistyped-option', flag: '--limit', type: 'number', text: 'five' } },
    ])
  })

  it.each([
    { words: ['--limit', '5'], error: { kind: 'missing-argument', name: 'account' } },
    { words: ['acme', 'other', '--limit', '5'], error: { kind: 'unexpected-arguments', words: ['other'] } },
    { words: ['acme', '--limit'], error: { kind: 'option-without-value', flag: '--limit' } },
  ])('words that do not fit are refused as $error.kind', ({ words, error }) => {
    expect(list.prepare(words)).toStrictEqual({ ok: false, error })
  })
})
