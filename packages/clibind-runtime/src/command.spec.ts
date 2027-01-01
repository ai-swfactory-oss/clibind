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
          limit: { kind: 'option', flag: '--limit', aliases: [], env: [], type: 'number', presence: { kind: 'required' } },
          missed: { kind: 'switch', flag: '--missed', aliases: [], default: false, negation: { kind: 'none' } },
        },
        output: 'json',
        exits: [],
      },
      (_: string, input) => Promise.resolve({ ok: true, value: input }),
      [],
    )
  })

  it('a required option that is left out is refused as missing', () => {
    expect(list.prepare(['acme'], {})).toStrictEqual({ ok: false, error: { kind: 'missing-option', flag: '--limit' } })
  })

  it('an option the command does not declare is refused as unknown', () => {
    expect(list.prepare(['acme', '--limit', '5', '--verbose'], {})).toStrictEqual({
      ok: false,
      error: { kind: 'unknown-option', flag: { kind: 'given', value: '--verbose' } },
    })
  })

  it('a word that is not printed is held as absent', () => {
    expect(list.prepare(['acme', '--limit', '5', '--abc def'], {})).toStrictEqual({
      ok: false,
      error: { kind: 'unknown-option', flag: { kind: 'absent' } },
    })
  })

  it('a number option given a word is refused as mistyped', () => {
    expect(list.prepare(['acme', '--limit', 'five'], {})).toStrictEqual({
      ok: false,
      error: { kind: 'mistyped-option', flag: '--limit', type: 'number', text: { kind: 'given', value: 'five' } },
    })
  })

  it('a required positional that is left out is refused as missing', () => {
    expect(list.prepare(['--limit', '5'], {})).toStrictEqual({ ok: false, error: { kind: 'missing-argument', name: 'account' } })
  })

  it('a word after the last positional is refused as unexpected', () => {
    expect(list.prepare(['acme', 'other', '--limit', '5'], {})).toStrictEqual({
      ok: false,
      error: { kind: 'unexpected-arguments', command: ['calls', 'list'], takes: 1, given: 2 },
    })
  })

  it('arguments too many are held as counts', () => {
    expect(list.prepare(['acme', 'secret', 'word', '--limit', '5'], {})).toStrictEqual({
      ok: false,
      error: { kind: 'unexpected-arguments', command: ['calls', 'list'], takes: 1, given: 3 },
    })
  })

  it('an option at the end of the words is refused as without a value', () => {
    expect(list.prepare(['acme', '--limit'], {})).toStrictEqual({ ok: false, error: { kind: 'option-without-value', flag: '--limit' } })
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
            env: [],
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
      [],
    )
  })

  it.each(['sideways', 'Up'])('a positional with the choice of up and down refuses %s', text => {
    expect(sort.prepare([text, '--state', 'open'], {})).toStrictEqual({
      ok: false,
      error: { kind: 'unlisted-argument', name: 'order', values: ['up', 'down'], text: { kind: 'given', value: text } },
    })
  })

  it.each(['held', 'Open'])('an option with the choice of open and closed refuses %s', text => {
    expect(sort.prepare(['up', '--state', text], {})).toStrictEqual({
      ok: false,
      error: { kind: 'unlisted-option', flag: '--state', values: ['open', 'closed'], text: { kind: 'given', value: text } },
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
          since: { kind: 'option', flag: '--since', aliases: [], env: [], type: 'string', presence: { kind: 'optional' } },
          limit: { kind: 'option', flag: '--limit', aliases: [], env: [], type: 'number', presence: { kind: 'defaulted', value: 20 } },
        },
        output: 'json',
        exits: [],
      },
      (_: string, input) => Promise.resolve({ ok: true, value: input }),
      [],
    )
  })

  it('a defaulted option given a value of the wrong type is refused and not replaced by its default', () => {
    expect(search.prepare(['--limit', 'five'], {})).toStrictEqual({
      ok: false,
      error: { kind: 'mistyped-option', flag: '--limit', type: 'number', text: { kind: 'given', value: 'five' } },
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
      [],
    )
  })

  it('a word after an optional positional is refused as unexpected', () => {
    expect(get.prepare(['call-1', '2', 'extra'], {})).toStrictEqual({
      ok: false,
      error: { kind: 'unexpected-arguments', command: ['calls', 'get'], takes: 2, given: 3 },
    })
  })
})

const FLAGS: CommandInputs = {
  output: { kind: 'option', flag: '--output', aliases: ['-o', '--out'], env: [], type: 'string', presence: { kind: 'required' } },
  color: {
    kind: 'switch',
    flag: '--color',
    aliases: ['-c'],
    default: false,
    negation: { kind: 'flag', flag: '--no-color' },
  },
}

describe('the flags of a command', () => {
  it('an option is read from its main flag', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['--output', 'out.txt'], {}, [])).toStrictEqual({
      ok: true,
      value: { output: 'out.txt', color: false },
    })
  })

  it('an option is read from its first alias', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['-o', 'out.txt'], {}, [])).toStrictEqual({
      ok: true,
      value: { output: 'out.txt', color: false },
    })
  })

  it('an option is read from its second alias', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['--out', 'out.txt'], {}, [])).toStrictEqual({
      ok: true,
      value: { output: 'out.txt', color: false },
    })
  })

  it('an alias of a switch turns it on', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['--output', 'out.txt', '--no-color', '-c'], {}, [])).toStrictEqual({
      ok: true,
      value: { output: 'out.txt', color: true },
    })
  })

  it('an option takes the value after an equals sign', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['--output=out.txt'], {}, [])).toStrictEqual({
      ok: true,
      value: { output: 'out.txt', color: false },
    })
  })

  it('an option takes the empty string when nothing follows the equals sign', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['--output='], {}, [])).toStrictEqual({ ok: true, value: { output: '', color: false } })
  })

  it('an option takes a value that starts with a dash after an equals sign', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['--output=-1=2'], {}, [])).toStrictEqual({
      ok: true,
      value: { output: '-1=2', color: false },
    })
  })

  it('an alias takes the value after an equals sign', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['-o=out.txt'], {}, [])).toStrictEqual({
      ok: true,
      value: { output: 'out.txt', color: false },
    })
  })

  it('a switch given a value is refused naming the switch', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['--color=true'], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'switch-with-value', flag: '--color' },
    })
  })

  it('an alias of a switch given a value is refused naming the switch', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['-c=true'], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'switch-with-value', flag: '--color' },
    })
  })

  it('the negation of a switch given an empty value is refused naming the switch', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['--no-color='], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'switch-with-value', flag: '--color' },
    })
  })

  it('a message names the main flag when another one was given', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['-o'], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'option-without-value', flag: '--output' },
    })
  })

  it('joined short flags are refused as unknown', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['-co', 'out.txt'], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'unknown-option', flag: { kind: 'given', value: '-c…' } },
    })
  })

  it('after a double dash a flag with an equals sign is a word', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['--', '--output=out.txt'], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'unexpected-arguments', command: [], takes: 0, given: 1 },
    })
  })
})

const LABELS: CommandInputs = {
  labels: { kind: 'repeated-option', flag: '--label', aliases: ['-l'], type: 'string', presence: { kind: 'optional' } },
}

const REQUIRED_LABELS: CommandInputs = {
  labels: { kind: 'repeated-option', flag: '--label', aliases: [], type: 'string', presence: { kind: 'required' } },
}

const STATES: CommandInputs = {
  states: {
    kind: 'repeated-option',
    flag: '--state',
    aliases: [],
    type: { kind: 'choice', values: ['open', 'closed'] },
    presence: { kind: 'optional' },
  },
}

const PAGES: CommandInputs = {
  pages: { kind: 'repeated-option', flag: '--page', aliases: [], type: 'number', presence: { kind: 'optional' } },
}

describe('an option that may be repeated', () => {
  it('passes every value in order, the empty string and a repeated value included', () => {
    expect(readInputs({ words: [], input: LABELS }, ['--label', 'b', '-l', '', '--label=a', '--label', 'b'], {}, [])).toStrictEqual({
      ok: true,
      value: { labels: ['b', '', 'a', 'b'] },
    })
  })

  it('passes numbers as numbers', () => {
    expect(readInputs({ words: [], input: PAGES }, ['--page', '2', '--page', '1'], {}, [])).toStrictEqual({
      ok: true,
      value: { pages: [2, 1] },
    })
  })

  it('passes an empty list when it is left out', () => {
    expect(readInputs({ words: [], input: LABELS }, [], {}, [])).toStrictEqual({ ok: true, value: { labels: [] } })
  })

  it('is refused naming its flag when it is required and left out', () => {
    expect(readInputs({ words: [], input: REQUIRED_LABELS }, [], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'missing-option', flag: '--label' },
    })
  })

  it('refuses the one value that is not in its choice', () => {
    expect(readInputs({ words: [], input: STATES }, ['--state', 'open', '--state', 'held', '--state', 'closed'], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'unlisted-option', flag: '--state', values: ['open', 'closed'], text: { kind: 'given', value: 'held' } },
    })
  })

  it('refuses the one value that is not a number', () => {
    expect(readInputs({ words: [], input: PAGES }, ['--page', '1', '--page', 'last'], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'mistyped-option', flag: '--page', type: 'number', text: { kind: 'given', value: 'last' } },
    })
  })
})

describe('an option that may not be repeated', () => {
  it('is refused naming its flag when it is given twice', () => {
    expect(readInputs({ words: [], input: FLAGS }, ['--output', 'a', '-o', 'b'], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'option-given-twice', flag: '--output' },
    })
  })
})

const FILES: CommandInputs = {
  target: { kind: 'positional', type: 'string', presence: { kind: 'required' } },
  files: { kind: 'repeated-positional', type: 'string', presence: { kind: 'optional' } },
}

const REQUIRED_FILES: CommandInputs = {
  files: { kind: 'repeated-positional', type: 'string', presence: { kind: 'required' } },
}

const KINDS: CommandInputs = {
  kinds: { kind: 'repeated-positional', type: { kind: 'choice', values: ['open', 'closed'] }, presence: { kind: 'optional' } },
}

describe('a positional that takes the remaining words', () => {
  it('passes every remaining word in order', () => {
    expect(readInputs({ words: [], input: FILES }, ['out', 'b', 'a', 'b'], {}, [])).toStrictEqual({
      ok: true,
      value: { target: 'out', files: ['b', 'a', 'b'] },
    })
  })

  it('passes an empty list when no word remains', () => {
    expect(readInputs({ words: [], input: FILES }, ['out'], {}, [])).toStrictEqual({ ok: true, value: { target: 'out', files: [] } })
  })

  it('is refused naming it when it is required and no word remains', () => {
    expect(readInputs({ words: [], input: REQUIRED_FILES }, [], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'missing-argument', name: 'files' },
    })
  })

  it('refuses the one word that is not in its choice', () => {
    expect(readInputs({ words: [], input: KINDS }, ['open', 'held', 'closed'], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'unlisted-argument', name: 'kinds', values: ['open', 'closed'], text: { kind: 'given', value: 'held' } },
    })
  })

  it('takes words that start with a dash and a second double dash after a double dash', () => {
    expect(readInputs({ words: [], input: REQUIRED_FILES }, ['run', '--', '-v', '--', '--opencli'], {}, [])).toStrictEqual({
      ok: true,
      value: { files: ['run', '-v', '--', '--opencli'] },
    })
  })

  it('refuses an unknown option before a double dash', () => {
    expect(readInputs({ words: [], input: REQUIRED_FILES }, ['run', '-v'], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'unknown-option', flag: { kind: 'given', value: '-v' } },
    })
  })
})

const REGION: CommandInputs = {
  region: {
    kind: 'option',
    flag: '--region',
    aliases: [],
    env: ['CALLS_REGION'],
    type: { kind: 'choice', values: ['north', 'south'] },
    presence: { kind: 'defaulted', value: 'north' },
  },
}

const REQUIRED_PAGE: CommandInputs = {
  page: { kind: 'option', flag: '--page', aliases: [], env: ['CALLS_PAGE'], type: 'number', presence: { kind: 'required' } },
}

const ZONE: CommandInputs = {
  zone: {
    kind: 'option',
    flag: '--zone',
    aliases: [],
    env: ['CALLS_ZONE', 'ZONE', 'LAST_ZONE'],
    type: 'string',
    presence: { kind: 'required' },
  },
}

const NOTE: CommandInputs = {
  note: { kind: 'option', flag: '--note', aliases: [], env: [], type: 'string', presence: { kind: 'required' } },
}

describe('an option that names an environment variable', () => {
  it('an option given by its flag ignores its variable', () => {
    expect(readInputs({ words: [], input: REGION }, ['--region', 'south'], { CALLS_REGION: 'east' }, [])).toStrictEqual({
      ok: true,
      value: { region: 'south' },
    })
  })

  it('an option left out is read from its variable', () => {
    expect(readInputs({ words: [], input: REGION }, [], { CALLS_REGION: 'south' }, [])).toStrictEqual({
      ok: true,
      value: { region: 'south' },
    })
  })

  it('an option whose variable is blank holds its default', () => {
    expect(readInputs({ words: [], input: REGION }, [], { CALLS_REGION: '  ' }, [])).toStrictEqual({ ok: true, value: { region: 'north' } })
  })

  it('an option with a variable and a blank flag value is read from its variable', () => {
    expect(readInputs({ words: [], input: REGION }, ['--region', ' '], { CALLS_REGION: 'south' }, [])).toStrictEqual({
      ok: true,
      value: { region: 'south' },
    })
  })

  it('an option is read from the first of its variables that is not blank', () => {
    expect(readInputs({ words: [], input: ZONE }, [], { CALLS_ZONE: ' ', ZONE: 'b', LAST_ZONE: 'c' }, [])).toStrictEqual({
      ok: true,
      value: { zone: 'b' },
    })
  })

  it('an option with no variable keeps an empty value', () => {
    expect(readInputs({ words: [], input: NOTE }, ['--note='], {}, [])).toStrictEqual({ ok: true, value: { note: '' } })
  })

  it('a required option given by neither is refused naming its flag and its variable', () => {
    expect(readInputs({ words: [], input: REQUIRED_PAGE }, [], {}, [])).toStrictEqual({
      ok: false,
      error: { kind: 'unset-option', flag: '--page', env: ['CALLS_PAGE'] },
    })
  })

  it('a variable that holds a word in place of a number is refused without its value', () => {
    expect(readInputs({ words: [], input: REQUIRED_PAGE }, [], { CALLS_PAGE: 'last' }, [])).toStrictEqual({
      ok: false,
      error: { kind: 'mistyped-variable', env: 'CALLS_PAGE', type: 'number' },
    })
  })

  it('a variable that holds a word outside the choice is refused without its value', () => {
    expect(readInputs({ words: [], input: REGION }, [], { CALLS_REGION: 'east' }, [])).toStrictEqual({
      ok: false,
      error: { kind: 'unlisted-variable', env: 'CALLS_REGION', values: ['north', 'south'] },
    })
  })
})
