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
          aliases: [],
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
    {
      name: 'view',
      description: 'Prints one call.',
      hidden: false,
      options: [
        {
          name: '--fields',
          aliases: ['--json'],
          description: 'Which fields.',
          hidden: false,
          required: false,
          arguments: [{ name: 'fields', required: true, acceptedValues: [] }],
          metadata: [],
        },
      ],
      arguments: [],
      commands: [],
      exitCodes: [],
    },
    {
      name: 'watch',
      description: 'Watches calls.',
      hidden: false,
      options: [
        {
          name: '--text',
          aliases: [],
          description: 'Print text.',
          hidden: false,
          required: false,
          arguments: [],
          metadata: [{ name: 'negation', value: '--json' }],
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

  it('before the command words it is the switch, and after them the flag of a command that has it', () => {
    expect(readJsonSwitch(CALLS, '--json', ['--json', 'view', '--json', 'id,title'])).toStrictEqual({
      printing: 'json',
      words: ['view', '--json', 'id,title'],
    })
  })

  it('a second flag of the command with its value after an equals sign is left to the command', () => {
    expect(readJsonSwitch(CALLS, '--json', ['view', '--json=id,title'])).toStrictEqual({
      printing: 'declared',
      words: ['view', '--json=id,title'],
    })
  })

  it('a negation of a switch of the command is a flag of the command', () => {
    expect(readJsonSwitch(CALLS, '--json', ['watch', '--json'])).toStrictEqual({ printing: 'declared', words: ['watch', '--json'] })
  })
})
