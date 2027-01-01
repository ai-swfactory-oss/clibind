import { beforeAll, describe, expect, it } from 'vitest'

import { type Command, type CommandInputs, createCommand, readInputs } from './command'

describe('a command', () => {
  let list: Command<string>

  beforeAll(() => {
    list = createCommand(
      {
        words: ['calls', 'list'],
        input: {
          account: { kind: 'positional', type: 'string', presence: { kind: 'required' } },
          limit: { kind: 'option', flag: '--limit', aliases: [], type: 'number', presence: { kind: 'required' } },
          missed: { kind: 'switch', flag: '--missed', aliases: [], default: false, negation: { kind: 'none' } },
        },
        output: 'json',
        exits: [],
      },
      (_: string, input) => Promise.resolve({ ok: true, value: input }),
    )
  })

  it('a required option that is left out is refused as missing', () => {
    expect(list.prepare(['acme'])).toStrictEqual({ ok: false, error: { kind: 'missing-option', flag: '--limit' } })
  })

  it('an option the command does not declare is refused as unknown', () => {
    expect(list.prepare(['acme', '--limit', '5', '--verbose'])).toStrictEqual({
      ok: false,
      error: { kind: 'unknown-option', flag: '--verbose' },
    })
  })

  it('a number option given a word is refused as mistyped', () => {
    expect(list.prepare(['acme', '--limit', 'five'])).toStrictEqual({
      ok: false,
      error: { kind: 'mistyped-option', flag: '--limit', type: 'number', text: 'five' },
    })
  })

  it('a required positional that is left out is refused as missing', () => {
    expect(list.prepare(['--limit', '5'])).toStrictEqual({ ok: false, error: { kind: 'missing-argument', name: 'account' } })
  })

  it('a word after the last positional is refused as unexpected', () => {
    expect(list.prepare(['acme', 'other', '--limit', '5'])).toStrictEqual({
      ok: false,
      error: { kind: 'unexpected-arguments', words: ['other'] },
    })
  })

  it('an option at the end of the words is refused as without a value', () => {
    expect(list.prepare(['acme', '--limit'])).toStrictEqual({ ok: false, error: { kind: 'option-without-value', flag: '--limit' } })
  })
})

describe('a command whose inputs take one of a list of words', () => {
  let sort: Command<string>

  beforeAll(() => {
    sort = createCommand(
      {
        words: ['calls', 'sort'],
        input: {
          order: { kind: 'positional', type: { kind: 'choice', values: ['up', 'down'] }, presence: { kind: 'required' } },
          state: {
            kind: 'option',
            flag: '--state',
            aliases: [],
            type: { kind: 'choice', values: ['open', 'closed'] },
            presence: { kind: 'required' },
          },
        },
        output: 'json',
        exits: [],
      },
      (_: string, input) => {
        const words: readonly ['up' | 'down', 'open' | 'closed'] = [input.order, input.state]
        return Promise.resolve({ ok: true, value: words })
      },
    )
  })

  it.each(['sideways', 'Up'])('a positional with the choice of up and down refuses %s', text => {
    expect(sort.prepare([text, '--state', 'open'])).toStrictEqual({
      ok: false,
      error: { kind: 'unlisted-argument', name: 'order', values: ['up', 'down'], text },
    })
  })

  it.each(['held', 'Open'])('an option with the choice of open and closed refuses %s', text => {
    expect(sort.prepare(['up', '--state', text])).toStrictEqual({
      ok: false,
      error: { kind: 'unlisted-option', flag: '--state', values: ['open', 'closed'], text },
    })
  })
})

describe('a command whose options may be left out', () => {
  let search: Command<string>

  beforeAll(() => {
    search = createCommand(
      {
        words: ['calls', 'search'],
        input: {
          since: { kind: 'option', flag: '--since', aliases: [], type: 'string', presence: { kind: 'optional' } },
          limit: { kind: 'option', flag: '--limit', aliases: [], type: 'number', presence: { kind: 'defaulted', value: 20 } },
        },
        output: 'json',
        exits: [],
      },
      (_: string, input) => Promise.resolve({ ok: true, value: input }),
    )
  })

  it('a defaulted option given a value of the wrong type is refused and not replaced by its default', () => {
    expect(search.prepare(['--limit', 'five'])).toStrictEqual({
      ok: false,
      error: { kind: 'mistyped-option', flag: '--limit', type: 'number', text: 'five' },
    })
  })
})

describe('a command whose last positional may be left out', () => {
  let get: Command<string>

  beforeAll(() => {
    get = createCommand(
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
  })

  it('a word after an optional positional is refused as unexpected', () => {
    expect(get.prepare(['call-1', '2', 'extra'])).toStrictEqual({ ok: false, error: { kind: 'unexpected-arguments', words: ['extra'] } })
  })
})

const FLAGS: CommandInputs = {
  output: { kind: 'option', flag: '--output', aliases: ['-o', '--out'], type: 'string', presence: { kind: 'required' } },
  color: {
    kind: 'switch',
    flag: '--color',
    aliases: ['-c'],
    default: false,
    negation: { kind: 'flag', flag: '--no-color' },
  },
}

describe('the flags of a command', () => {
  it.each(['--output', '-o', '--out'])('the flag %s of an option sets its field', flag => {
    expect(readInputs(FLAGS, [flag, 'out.txt'])).toStrictEqual({ ok: true, value: { output: 'out.txt', color: false } })
  })

  it.each(['--color', '-c'])('the flag %s of a switch turns it on', flag => {
    expect(readInputs(FLAGS, ['--output', 'out.txt', '--no-color', flag])).toStrictEqual({
      ok: true,
      value: { output: 'out.txt', color: true },
    })
  })

  it.each([
    { word: '--output=out.txt', output: 'out.txt' },
    { word: '--output=', output: '' },
    { word: '--output=-1=2', output: '-1=2' },
    { word: '-o=out.txt', output: 'out.txt' },
  ])('an option takes the value after an equals sign: $word', ({ word, output }) => {
    expect(readInputs(FLAGS, [word])).toStrictEqual({ ok: true, value: { output, color: false } })
  })

  it.each(['--color=true', '-c=true', '--no-color='])('a switch written %s is refused naming the switch', word => {
    expect(readInputs(FLAGS, [word])).toStrictEqual({ ok: false, error: { kind: 'switch-with-value', flag: '--color' } })
  })

  it('a message names the main flag when another one was given', () => {
    expect(readInputs(FLAGS, ['-o'])).toStrictEqual({ ok: false, error: { kind: 'option-without-value', flag: '--output' } })
  })

  it('joined short flags are refused as unknown', () => {
    expect(readInputs(FLAGS, ['-co', 'out.txt'])).toStrictEqual({ ok: false, error: { kind: 'unknown-option', flag: '-co' } })
  })

  it('after a double dash a flag with an equals sign is a word', () => {
    expect(readInputs(FLAGS, ['--', '--output=out.txt'])).toStrictEqual({
      ok: false,
      error: { kind: 'unexpected-arguments', words: ['--output=out.txt'] },
    })
  })
})
