import { describe, expect, it } from 'vitest'

import { helpText } from './help'
import type { OpenCliTemplate } from './opencli'

const OPENCLI: OpenCliTemplate = {
  opencli: '0.1',
  info: { title: 'calls' },
  command: {
    name: 'calls',
    description: 'Reads phone calls.',
    options: [
      {
        name: '--account',
        description: 'The account to read.',
        required: false,
        arguments: [{ name: 'account', required: true, acceptedValues: [] }],
        metadata: [],
      },
    ],
    arguments: [],
    commands: [
      {
        name: 'calls',
        description: 'Counts calls.',
        options: [],
        arguments: [],
        commands: [
          {
            name: 'list',
            description: 'Lists calls.',
            options: [
              {
                name: '--limit',
                description: 'How many calls.',
                required: true,
                arguments: [{ name: 'limit', required: true, acceptedValues: [] }],
                metadata: [],
              },
              { name: '--missed', description: 'Only missed calls.', required: false, arguments: [], metadata: [] },
            ],
            arguments: [{ name: 'account', description: 'Whose calls.', required: true, acceptedValues: [], metadata: [] }],
            commands: [],
          },
          {
            name: 'sort',
            description: 'Sorts calls.',
            options: [
              {
                name: '--state',
                description: 'Which calls.',
                required: false,
                arguments: [{ name: 'state', required: true, acceptedValues: ['open', 'closed'] }],
                metadata: [{ name: 'default', value: 'open' }],
              },
            ],
            arguments: [{ name: 'order', description: 'The order.', required: true, acceptedValues: ['up', 'down'], metadata: [] }],
            commands: [],
          },
          {
            name: 'get',
            description: 'Prints one call.',
            options: [
              {
                name: '--lines',
                description: 'How many lines.',
                required: false,
                arguments: [{ name: 'lines', required: true, acceptedValues: [] }],
                metadata: [{ name: 'default', value: 20 }],
              },
            ],
            arguments: [
              { name: 'id', description: 'The call.', required: true, acceptedValues: [], metadata: [] },
              { name: 'page', description: 'The page to print.', required: false, acceptedValues: [], metadata: [] },
            ],
            commands: [],
          },
        ],
      },
    ],
    exitCodes: [{ code: 0, description: 'success' }],
    metadata: [],
  },
}

const WITH_SETTINGS: OpenCliTemplate = {
  opencli: '0.1',
  info: { title: 'calls' },
  command: {
    name: 'calls',
    description: 'Reads phone calls.',
    options: [],
    arguments: [],
    commands: [],
    exitCodes: [],
    metadata: [
      {
        name: 'environment',
        value: { name: 'CALLS_TOKEN', description: 'The access token.', required: true, acceptedValues: [], metadata: [] },
      },
      {
        name: 'environment',
        value: {
          name: 'CALLS_REGION',
          description: 'The region.',
          required: false,
          acceptedValues: ['north', 'south'],
          metadata: [{ name: 'default', value: 'north' }],
        },
      },
    ],
  },
}

const WITH_SWITCH: OpenCliTemplate = {
  opencli: '0.1',
  info: { title: 'calls' },
  command: {
    name: 'calls',
    description: 'Reads phone calls.',
    options: [
      {
        name: '--color',
        description: 'Use colours.',
        required: false,
        arguments: [],
        metadata: [
          { name: 'negation', value: '--no-color' },
          { name: 'default', value: true },
        ],
      },
    ],
    arguments: [],
    commands: [],
    exitCodes: [],
    metadata: [],
  },
}

const SWITCH_HELP = `Usage: calls [options]

Reads phone calls.

Global options:
  [--color | --no-color]  Use colours. Default: true.
  -h, --help              Print this help.
  --version               Print the version.
  --opencli               Print the OpenCLI document.
`

const SETTINGS_HELP = `Usage: calls [options]

Reads phone calls.

Global options:
  -h, --help  Print this help.
  --version   Print the version.
  --opencli   Print the OpenCLI document.

Environment:
  CALLS_TOKEN     The access token.
  [CALLS_REGION]  The region. One of: north, south. Default: north.
`

const LIST_HELP = `Usage: calls calls list [options] <account>

Lists calls.

Arguments:
  account  Whose calls.

Options:
  --limit <limit>  How many calls.
  [--missed]       Only missed calls.

Global options:
  [--account <account>]  The account to read.
  -h, --help             Print this help.
  --version              Print the version.
  --opencli              Print the OpenCLI document.
`

const GET_HELP = `Usage: calls calls get [options] <id> [page]

Prints one call.

Arguments:
  id      The call.
  [page]  The page to print.

Options:
  [--lines <lines>]  How many lines. Default: 20.

Global options:
  [--account <account>]  The account to read.
  -h, --help             Print this help.
  --version              Print the version.
  --opencli              Print the OpenCLI document.
`

const SORT_HELP = `Usage: calls calls sort [options] <order>

Sorts calls.

Arguments:
  order  The order. One of: up, down.

Options:
  [--state <state>]  Which calls. One of: open, closed. Default: open.

Global options:
  [--account <account>]  The account to read.
  -h, --help             Print this help.
  --version              Print the version.
  --opencli              Print the OpenCLI document.
`

const ROOT_HELP = `Usage: calls <command> [options]

Reads phone calls.

Commands:
  calls  Counts calls.

Global options:
  [--account <account>]  The account to read.
  -h, --help             Print this help.
  --version              Print the version.
  --opencli              Print the OpenCLI document.
`

describe('help', () => {
  it('--help shows an input that may be left out in square brackets and shows a default', () => {
    expect(helpText(OPENCLI, ['calls', 'get', '--help'])).toBe(GET_HELP)
  })

  it('--help lists the accepted words of a choice', () => {
    expect(helpText(OPENCLI, ['calls', 'sort', '--help'])).toBe(SORT_HELP)
  })

  it.each([{ words: ['--account', 'acme', 'calls', 'list', '--help'] }, { words: ['calls', 'list', '-h'] }])(
    'the words $words print the help of the matched command',
    ({ words }) => {
      expect(helpText(OPENCLI, words)).toBe(LIST_HELP)
    },
  )

  it('--help lists an environment global under Environment and not under the global options', () => {
    expect(helpText(WITH_SETTINGS, ['--help'])).toBe(SETTINGS_HELP)
  })

  it('--help shows the negation of a switch beside its flag', () => {
    expect(helpText(WITH_SWITCH, ['--help'])).toBe(SWITCH_HELP)
  })

  it('--help with no command prints the help of the whole cli', () => {
    expect(helpText(OPENCLI, ['--help'])).toBe(ROOT_HELP)
  })
})
