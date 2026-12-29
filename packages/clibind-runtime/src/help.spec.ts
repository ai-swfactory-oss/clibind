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
      { name: '--account', description: 'The account to read.', required: false, arguments: [{ name: 'account', required: true }] },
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
              { name: '--limit', description: 'How many calls.', required: true, arguments: [{ name: 'limit', required: true }] },
              { name: '--missed', description: 'Only missed calls.', required: false, arguments: [] },
            ],
            arguments: [{ name: 'account', description: 'Whose calls.', required: true }],
            commands: [],
          },
        ],
      },
    ],
    exitCodes: [{ code: 0, description: 'success' }],
  },
}

const LIST_HELP = `Usage: calls calls list [options] <account>

Lists calls.

Arguments:
  account  Whose calls.

Options:
  --limit <limit>  How many calls.
  --missed         Only missed calls.

Global options:
  --account <account>  The account to read.
  -h, --help           Print this help.
  --version            Print the version.
  --opencli            Print the OpenCLI document.
`

const ROOT_HELP = `Usage: calls <command> [options]

Reads phone calls.

Commands:
  calls  Counts calls.

Global options:
  --account <account>  The account to read.
  -h, --help           Print this help.
  --version            Print the version.
  --opencli            Print the OpenCLI document.
`

describe('help', () => {
  it.each([{ words: ['--account', 'acme', 'calls', 'list', '--help'] }, { words: ['calls', 'list', '-h'] }])(
    'the words $words print the help of the matched command',
    ({ words }) => {
      expect(helpText(OPENCLI, words)).toBe(LIST_HELP)
    },
  )

  it('--help with no command prints the help of the whole cli', () => {
    expect(helpText(OPENCLI, ['--help'])).toBe(ROOT_HELP)
  })
})
