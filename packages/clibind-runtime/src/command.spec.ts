import { assert, beforeAll, describe, expect, it } from 'vitest'

import { type Command, command } from './command'

describe('a command', () => {
  let list: Command<string>
  let refusals: readonly unknown[]

  beforeAll(() => {
    list = command(
      {
        words: ['calls', 'list'],
        input: {
          account: { kind: 'positional', type: 'string', presence: { kind: 'required' } },
          limit: { kind: 'option', flag: '--limit', type: 'number', presence: { kind: 'required' } },
          missed: { kind: 'switch', flag: '--missed', default: false, negation: { kind: 'none' } },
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

const CHOICES = [
  ['up', '--state', 'open'],
  ['sideways', '--state', 'open'],
  ['Up', '--state', 'open'],
  ['up', '--state', 'held'],
  ['up', '--state', 'Open'],
]

describe('a command whose inputs take one of a list of words', () => {
  let read: readonly unknown[]

  beforeAll(async () => {
    const sort = command(
      {
        words: ['calls', 'sort'],
        input: {
          order: { kind: 'positional', type: { kind: 'choice', values: ['up', 'down'] }, presence: { kind: 'required' } },
          state: { kind: 'option', flag: '--state', type: { kind: 'choice', values: ['open', 'closed'] }, presence: { kind: 'required' } },
        },
        output: 'json',
        exits: [],
      },
      (_: string, input) => {
        const words: readonly ['up' | 'down', 'open' | 'closed'] = [input.order, input.state]
        return Promise.resolve({ ok: true, value: words })
      },
    )
    read = await Promise.all(
      CHOICES.map(async words => {
        const call = sort.prepare(words)
        if (!call.ok) return call.error
        const ending = await call.value('sdk')
        return ending.text
      }),
    )
  })

  it('a positional and an option with a choice pass a listed word and refuse another, also when only its case differs', () => {
    expect(read).toStrictEqual([
      '["up","open"]\n',
      { kind: 'unlisted-argument', name: 'order', values: ['up', 'down'], text: 'sideways' },
      { kind: 'unlisted-argument', name: 'order', values: ['up', 'down'], text: 'Up' },
      { kind: 'unlisted-option', flag: '--state', values: ['open', 'closed'], text: 'held' },
      { kind: 'unlisted-option', flag: '--state', values: ['open', 'closed'], text: 'Open' },
    ])
  })
})

const SEARCHES = [[], ['--since', '2026-01-01'], ['--since', ''], ['--limit', '5']]

describe('a command whose options may be left out', () => {
  let optional: readonly string[]
  let empty: readonly string[]
  let defaulted: readonly string[]
  let mistyped: unknown

  beforeAll(async () => {
    const search = command(
      {
        words: ['calls', 'search'],
        input: {
          since: { kind: 'option', flag: '--since', type: 'string', presence: { kind: 'optional' } },
          limit: { kind: 'option', flag: '--limit', type: 'number', presence: { kind: 'defaulted', value: 20 } },
        },
        output: 'json',
        exits: [],
      },
      (_: string, input) => Promise.resolve({ ok: true, value: input }),
    )
    const texts = await Promise.all(
      SEARCHES.map(async words => {
        const call = search.prepare(words)
        assert(call.ok, 'the words are refused')
        const ending = await call.value('sdk')
        return ending.text
      }),
    )
    optional = texts.slice(0, 2)
    empty = texts.slice(2, 3)
    defaulted = [...texts.slice(0, 1), ...texts.slice(3)]
    mistyped = search.prepare(['--limit', 'five'])
  })

  it('an optional option is passed as given with its value, and as absent when it is left out', () => {
    expect(optional).toStrictEqual([
      '{"since":{"kind":"absent"},"limit":20}\n',
      '{"since":{"kind":"given","value":"2026-01-01"},"limit":20}\n',
    ])
  })

  it('an optional option given the empty string is passed as given with the empty string', () => {
    expect(empty).toStrictEqual(['{"since":{"kind":"given","value":""},"limit":20}\n'])
  })

  it('a defaulted option left out is passed as its default, and one that is given is passed as given', () => {
    expect(defaulted).toStrictEqual(['{"since":{"kind":"absent"},"limit":20}\n', '{"since":{"kind":"absent"},"limit":5}\n'])
  })

  it('a defaulted option given a value of the wrong type is refused and not replaced by its default', () => {
    expect(mistyped).toStrictEqual({ ok: false, error: { kind: 'mistyped-option', flag: '--limit', type: 'number', text: 'five' } })
  })
})

const SWITCHED = [[], ['--color'], ['--no-color'], ['--color', '--no-color'], ['--no-color', '--color'], ['--missed']]

describe('a command with a switch that is on by default', () => {
  let read: readonly string[]

  beforeAll(async () => {
    const print = command(
      {
        words: ['calls', 'print'],
        input: {
          color: { kind: 'switch', flag: '--color', default: true, negation: { kind: 'flag', flag: '--no-color' } },
          missed: { kind: 'switch', flag: '--missed', default: false, negation: { kind: 'none' } },
        },
        output: 'json',
        exits: [],
      },
      (_: string, input) => Promise.resolve({ ok: true, value: input }),
    )
    read = await Promise.all(
      SWITCHED.map(async words => {
        const call = print.prepare(words)
        assert(call.ok, 'the words are refused')
        const ending = await call.value('sdk')
        return ending.text
      }),
    )
  })

  it('a switch holds its default when absent, and the last of its flag and its negation when given', () => {
    expect(read).toStrictEqual([
      '{"color":true,"missed":false}\n',
      '{"color":true,"missed":false}\n',
      '{"color":false,"missed":false}\n',
      '{"color":false,"missed":false}\n',
      '{"color":true,"missed":false}\n',
      '{"color":true,"missed":true}\n',
    ])
  })
})

describe('a command whose last positional may be left out', () => {
  let read: readonly unknown[]

  beforeAll(async () => {
    const get = command(
      {
        words: ['calls', 'get'],
        input: {
          id: { kind: 'positional', type: 'string', presence: { kind: 'required' } },
          page: { kind: 'positional', type: 'number', presence: { kind: 'optional' } },
        },
        output: 'json',
        exits: [],
      },
      (_: string, input) => Promise.resolve({ ok: true, value: input }),
    )
    const one = get.prepare(['call-1'])
    const two = get.prepare(['call-1', '2'])
    assert(one.ok, 'one word is refused')
    assert(two.ok, 'two words are refused')
    const endings = [await one.value('sdk'), await two.value('sdk')]
    read = [...endings.map(({ text }) => text), get.prepare(['call-1', '2', 'extra'])]
  })

  it('a required and an optional positional accept one or two words and refuse a third', () => {
    expect(read).toStrictEqual([
      '{"id":"call-1","page":{"kind":"absent"}}\n',
      '{"id":"call-1","page":{"kind":"given","value":2}}\n',
      { ok: false, error: { kind: 'unexpected-arguments', words: ['extra'] } },
    ])
  })
})
