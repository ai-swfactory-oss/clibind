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

const WITH_ROOT_COMMAND: OpenCliCommand = {
  ...CALLS,
  options: [
    {
      name: '--json',
      aliases: ['--fields'],
      description: 'Which fields.',
      hidden: false,
      required: false,
      arguments: [{ name: 'fields', required: true, acceptedValues: [] }],
      metadata: [{ name: 'root-command', value: true }],
    },
    { name: '--json', aliases: [], description: 'Print JSON.', hidden: false, required: false, arguments: [], metadata: [] },
  ],
}

const LOG: OpenCliCommand = {
  name: 'tool',
  description: 'Reads logs.',
  hidden: false,
  options: [{ name: '--json', aliases: [], description: 'Print JSON.', hidden: false, required: false, arguments: [], metadata: [] }],
  arguments: [],
  commands: [
    {
      name: 'log',
      description: 'Prints the log.',
      hidden: false,
      options: [
        { name: '--all', aliases: [], description: 'Every line.', hidden: false, required: false, arguments: [], metadata: [] },
        {
          name: '--json',
          aliases: [],
          description: 'Which fields.',
          hidden: false,
          required: false,
          arguments: [{ name: 'fields', required: true, acceptedValues: [] }],
          metadata: [],
        },
      ],
      arguments: [],
      commands: [{ name: 'clear', description: 'Clears the log.', hidden: false, options: [], arguments: [], commands: [], exitCodes: [] }],
      exitCodes: [],
    },
  ],
  exitCodes: [],
}

const CALLS_GROUP: OpenCliCommand = { ...CALLS, name: 'tool', commands: [CALLS] }

describe('the json switch', () => {
  it('words without the switch are left as they are', () => {
    expect(readJsonSwitch(CALLS, '--json', ['list'])).toStrictEqual({ printing: 'declared', hasValue: false, words: ['list'] })
  })

  it('the switch is taken out of the words, also when it is given twice', () => {
    expect(readJsonSwitch(CALLS, '--json', ['--json', 'list', '--verbose', '--json'])).toStrictEqual({
      printing: 'json',
      hasValue: false,
      words: ['list', '--verbose'],
    })
  })

  it('the word is not the switch as the value of an option', () => {
    expect(readJsonSwitch(CALLS, '--json', ['list', '--since', '--json'])).toStrictEqual({
      printing: 'declared',
      hasValue: false,
      words: ['list', '--since', '--json'],
    })
  })

  it('the word is not the switch after a double dash', () => {
    expect(readJsonSwitch(CALLS, '--json', ['list', '--', '--json'])).toStrictEqual({
      printing: 'declared',
      hasValue: false,
      words: ['list', '--', '--json'],
    })
  })

  it('before the command words it is the switch, and after them the flag of a command that has it', () => {
    expect(readJsonSwitch(CALLS, '--json', ['--json', 'view', '--json', 'id,title'])).toStrictEqual({
      printing: 'json',
      hasValue: false,
      words: ['view', '--json', 'id,title'],
    })
  })

  it('a second flag of the command with its value after an equals sign is left to the command', () => {
    expect(readJsonSwitch(CALLS, '--json', ['view', '--json=id,title'])).toStrictEqual({
      printing: 'declared',
      hasValue: false,
      words: ['view', '--json=id,title'],
    })
  })

  it('a negation of a switch of the command is a flag of the command', () => {
    expect(readJsonSwitch(CALLS, '--json', ['watch', '--json'])).toStrictEqual({
      printing: 'declared',
      hasValue: false,
      words: ['watch', '--json'],
    })
  })

  it('with no command words the word is the flag of a root command that has it', () => {
    expect(readJsonSwitch(WITH_ROOT_COMMAND, '--json', ['--json', 'id,title'])).toStrictEqual({
      printing: 'declared',
      hasValue: false,
      words: ['--json', 'id,title'],
    })
  })

  it('before the words of a command it is the switch, also when the root command has that flag', () => {
    expect(readJsonSwitch(WITH_ROOT_COMMAND, '--json', ['--json', 'list'])).toStrictEqual({
      printing: 'json',
      hasValue: false,
      words: ['list'],
    })
  })

  it('the other flag of that option of the root command still takes the next word as its value', () => {
    expect(readJsonSwitch(WITH_ROOT_COMMAND, '--json', ['--fields', 'list'])).toStrictEqual({
      printing: 'declared',
      hasValue: false,
      words: ['--fields', 'list'],
    })
  })

  it('a command word after an option does not take the flag from the command that runs', () => {
    expect(readJsonSwitch(LOG, '--json', ['log', '--all', 'clear', '--json', 'id'])).toStrictEqual({
      printing: 'declared',
      hasValue: false,
      words: ['log', '--all', 'clear', '--json', 'id'],
    })
  })

  it('the switch between two command words is taken out, and a flag after them is that of the longer command', () => {
    expect(readJsonSwitch(CALLS_GROUP, '--json', ['calls', '--json', 'view', '--json', 'id'])).toStrictEqual({
      printing: 'json',
      hasValue: false,
      words: ['calls', 'view', '--json', 'id'],
    })
  })

  it('a flag of the command with a value after an equals sign stays with the command', () => {
    expect(readJsonSwitch(LOG, '--json', ['log', '--json=id'])).toStrictEqual({
      printing: 'declared',
      hasValue: false,
      words: ['log', '--json=id'],
    })
  })

  it('the switch with a value after an equals sign is taken out and does not turn json on', () => {
    expect(readJsonSwitch(LOG, '--json', ['--json=1', 'log', '--json', 'id'])).toStrictEqual({
      printing: 'declared',
      hasValue: true,
      words: ['log', '--json', 'id'],
    })
  })

  it('the switch with a value after an equals sign is not the switch as the value of an option', () => {
    expect(readJsonSwitch(CALLS, '--json', ['list', '--since', '--json=1'])).toStrictEqual({
      printing: 'declared',
      hasValue: false,
      words: ['list', '--since', '--json=1'],
    })
  })
})
