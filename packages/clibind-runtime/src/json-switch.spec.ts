import { describe, expect, it } from 'vitest'

import { readJsonSwitch } from './json-switch'
import type { OpenCliCommand } from './opencli'

const CALLS: OpenCliCommand = {
  name: 'calls',
  description: 'Reads calls.',
  hidden: false,
  options: [],
  arguments: [],
  commands: [
    {
      name: 'list',
      description: 'Lists calls.',
      hidden: false,
      options: [
        {
          name: '--since',
          description: 'First day.',
          hidden: false,
          required: false,
          arguments: [{ name: 'since', required: true, acceptedValues: [] }],
          metadata: [],
        },
      ],
      arguments: [],
      commands: [],
      exitCodes: [],
    },
  ],
  exitCodes: [],
}

describe('the json switch', () => {
  it('words without the switch are left as they are', () => {
    expect(readJsonSwitch(CALLS, '--json', ['list'])).toStrictEqual({ printing: 'declared', words: ['list'] })
  })

  it('the switch is taken out of the words, also when it is given twice', () => {
    expect(readJsonSwitch(CALLS, '--json', ['--json', 'list', '--verbose', '--json'])).toStrictEqual({
      printing: 'json',
      words: ['list', '--verbose'],
    })
  })

  it('the word is not the switch as the value of an option', () => {
    expect(readJsonSwitch(CALLS, '--json', ['list', '--since', '--json'])).toStrictEqual({
      printing: 'declared',
      words: ['list', '--since', '--json'],
    })
  })

  it('the word is not the switch after a double dash', () => {
    expect(readJsonSwitch(CALLS, '--json', ['list', '--', '--json'])).toStrictEqual({
      printing: 'declared',
      words: ['list', '--', '--json'],
    })
  })
})
