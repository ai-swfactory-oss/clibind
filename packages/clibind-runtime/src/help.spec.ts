import { describe, expect, it } from 'vitest'

import { helpText } from './help'
import type { OpenCliTemplate } from './opencli'

const OPENCLI: OpenCliTemplate = {
  opencli: '0.1',
  info: { title: 'calls' },
  command: {
    name: 'calls',
    description: 'Reads phone calls.',
    hidden: false,
    options: [
      {
        name: '--account',
        aliases: [],
        description: 'The account to read.',
        hidden: false,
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
                name: '--limit',
                aliases: [],
                description: 'How many calls.',
                hidden: false,
                required: true,
                arguments: [{ name: 'limit', required: true, acceptedValues: [] }],
                metadata: [],
              },
              {
                name: '--missed',
                aliases: [],
                description: 'Only missed calls.',
                hidden: false,
                required: false,
                arguments: [],
                metadata: [],
              },
            ],
            arguments: [{ name: 'account', description: 'Whose calls.', hidden: false, required: true, acceptedValues: [], metadata: [] }],
            commands: [],
            exitCodes: [],
          },
          {
            name: 'sort',
            description: 'Sorts calls.',
            hidden: false,
            options: [
              {
                name: '--state',
                aliases: [],
                description: 'Which calls.',
                hidden: false,
                required: false,
                arguments: [{ name: 'state', required: true, acceptedValues: ['open', 'closed'] }],
                metadata: [{ name: 'default', value: 'open' }],
              },
            ],
            arguments: [
              { name: 'order', description: 'The order.', hidden: false, required: true, acceptedValues: ['up', 'down'], metadata: [] },
            ],
            commands: [],
            exitCodes: [],
          },
          {
            name: 'get',
            description: 'Prints one call.',
            hidden: false,
            options: [
              {
                name: '--lines',
                aliases: [],
                description: 'How many lines.',
                hidden: false,
                required: false,
                arguments: [{ name: 'lines', required: true, acceptedValues: [] }],
                metadata: [{ name: 'default', value: 20 }],
              },
            ],
            arguments: [
              { name: 'id', description: 'The call.', hidden: false, required: true, acceptedValues: [], metadata: [] },
              { name: 'page', description: 'The page to print.', hidden: false, required: false, acceptedValues: [], metadata: [] },
            ],
            commands: [],
            exitCodes: [],
          },
        ],
        exitCodes: [],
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
    hidden: false,
    options: [],
    arguments: [],
    commands: [],
    exitCodes: [],
    metadata: [
      {
        name: 'environment',
        value: { name: 'CALLS_TOKEN', description: 'The access token.', hidden: false, required: true, acceptedValues: [], metadata: [] },
      },
      {
        name: 'environment',
        value: {
          name: 'CALLS_REGION',
          description: 'The region.',
          hidden: false,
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
    hidden: false,
    options: [
      {
        name: '--color',
        aliases: [],
        description: 'Use colours.',
        hidden: false,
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

const NOTES: OpenCliTemplate = {
  opencli: '0.1',
  info: { title: 'notes' },
  command: {
    name: 'notes',
    description: 'Keeps notes.',
    hidden: false,
    options: [],
    arguments: [],
    commands: [
      {
        name: 'add',
        description: 'Adds a note.\nThe newest note comes first.',
        hidden: false,
        options: [
          {
            name: '--tag',
            aliases: [],
            description: 'The tag.\n\nA tag is one word.',
            hidden: false,
            required: false,
            arguments: [{ name: 'tag', required: true, acceptedValues: [] }],
            metadata: [{ name: 'default', value: 'inbox' }],
          },
        ],
        arguments: [{ name: 'text', description: 'The note.', hidden: false, required: true, acceptedValues: [], metadata: [] }],
        commands: [],
        exitCodes: [
          { code: 0, description: 'success' },
          { code: 3, description: 'full, locked' },
          { code: 141, description: 'broken-pipe' },
        ],
      },
    ],
    exitCodes: [{ code: 0, description: 'success' }],
    metadata: [],
  },
}

const WITH_LISTS: OpenCliTemplate = {
  ...NOTES,
  command: {
    ...NOTES.command,
    commands: [
      {
        name: 'drop',
        description: 'Drops notes.',
        hidden: false,
        options: [],
        arguments: [
          {
            name: 'ids',
            description: 'The notes.',
            hidden: false,
            required: true,
            acceptedValues: [],
            metadata: [{ name: 'repeatable', value: true }],
          },
        ],
        commands: [],
        exitCodes: [],
      },
      {
        name: 'show',
        description: 'Shows notes.',
        hidden: false,
        options: [],
        arguments: [
          {
            name: 'kinds',
            description: 'The kinds.',
            hidden: false,
            required: false,
            acceptedValues: ['new', 'old'],
            metadata: [{ name: 'repeatable', value: true }],
          },
        ],
        commands: [],
        exitCodes: [],
      },
    ],
  },
}

const DROP_HELP = `Usage: notes drop [options] <ids...>

Drops notes.

Arguments:
  ids...  The notes.
`

const SHOW_HELP = `Usage: notes show [options] [kinds...]

Shows notes.

Arguments:
  [kinds...]  The kinds. One of: new, old.
`

const WITH_HIDDEN: OpenCliTemplate = {
  opencli: '0.1',
  info: { title: 'store' },
  command: {
    name: 'store',
    description: 'Keeps files.',
    hidden: false,
    options: [],
    arguments: [],
    commands: [
      {
        name: 'put',
        description: 'Stores a file.',
        hidden: false,
        options: [
          { name: '--force', aliases: [], description: 'Replace the file.', hidden: false, required: false, arguments: [], metadata: [] },
          { name: '--trace', aliases: [], description: 'Print every step.', hidden: true, required: false, arguments: [], metadata: [] },
        ],
        arguments: [
          { name: 'file', description: 'The file.', hidden: false, required: true, acceptedValues: [], metadata: [] },
          { name: 'seed', description: 'The seed.', hidden: true, required: false, acceptedValues: [], metadata: [] },
        ],
        commands: [],
        exitCodes: [],
      },
      { name: 'dump', description: 'Prints the store.', hidden: true, options: [], arguments: [], commands: [], exitCodes: [] },
    ],
    exitCodes: [],
    metadata: [],
  },
}

const WITH_ALIASES: OpenCliTemplate = {
  opencli: '0.1',
  info: { title: 'print' },
  command: {
    name: 'print',
    description: 'Prints calls.',
    hidden: false,
    options: [
      {
        name: '--output',
        aliases: ['-o', '--out'],
        description: 'The file to write.',
        hidden: false,
        required: false,
        arguments: [{ name: 'output', required: true, acceptedValues: [] }],
        metadata: [],
      },
      {
        name: '--color',
        aliases: ['-c'],
        description: 'Use colours.',
        hidden: false,
        required: false,
        arguments: [],
        metadata: [{ name: 'negation', value: '--no-color' }],
      },
      {
        name: '--label',
        aliases: [],
        description: 'A label.',
        hidden: false,
        required: false,
        arguments: [{ name: 'labels', required: true, acceptedValues: ['new', 'old'] }],
        metadata: [{ name: 'repeatable', value: true }],
      },
    ],
    arguments: [],
    commands: [{ name: 'all', description: 'Prints them all.', hidden: false, options: [], arguments: [], commands: [], exitCodes: [] }],
    exitCodes: [],
    metadata: [],
  },
}

const ALIASES_HELP = `Usage: print [global options] all [options]

Prints them all.

Global options:
  [--output, -o, --out <output>]  The file to write.
  [--color, -c | --no-color]      Use colours.
  [--label <labels>]...           A label. One of: new, old.
  -h, --help                      Print this help.
  --version                       Print the version.
  --opencli                       Print the OpenCLI document.
`

const STORE_HELP = `Usage: store <command> [options]

Keeps files.

Commands:
  put  Stores a file.

Global options:
  -h, --help  Print this help.
  --version   Print the version.
  --opencli   Print the OpenCLI document.
`

const PUT_HELP = `Usage: store put [options] <file>

Stores a file.

Arguments:
  file  The file.

Options:
  [--force]  Replace the file.

Global options:
  -h, --help  Print this help.
  --version   Print the version.
  --opencli   Print the OpenCLI document.
`

const NOTES_HELP = `Usage: notes <command> [options]

Keeps notes.

Commands:
  add  Adds a note.
       The newest note comes first.

Global options:
  -h, --help  Print this help.
  --version   Print the version.
  --opencli   Print the OpenCLI document.
`

const ARGUMENTS_AND_OPTIONS = `Usage: notes add [options] <text>

Adds a note.
The newest note comes first.

Arguments:
  text  The note.

Options:
  [--tag <tag>]  The tag.

                 A tag is one word. Default: inbox.

Global options:
`

const EXIT_CODES = `
Exit codes:
  0    success
  3    full, locked
  141  broken-pipe
`

const SWITCH_HELP = `Usage: calls [global options] [options]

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

const LIST_HELP = `Usage: calls [global options] calls list [options] <account>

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

const GET_HELP = `Usage: calls [global options] calls get [options] <id> [page]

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

const SORT_HELP = `Usage: calls [global options] calls sort [options] <order>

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

const ROOT_HELP = `Usage: calls [global options] <command> [options]

Reads phone calls.

Commands:
  calls  Counts calls.

Global options:
  [--account <account>]  The account to read.
  -h, --help             Print this help.
  --version              Print the version.
  --opencli              Print the OpenCLI document.
`

const WITH_ROOT_COMMAND: OpenCliTemplate = {
  opencli: '0.1',
  info: { title: 'chat' },
  command: {
    name: 'chat',
    description: 'Talks.\n\nWith no command: Starts a session.',
    hidden: false,
    options: [
      {
        name: '--topic',
        aliases: [],
        description: 'What to talk about.',
        hidden: false,
        required: false,
        arguments: [{ name: 'topic', required: true, acceptedValues: [] }],
        metadata: [{ name: 'root-command', value: true }],
      },
      {
        name: '--account',
        aliases: [],
        description: 'The account.',
        hidden: false,
        required: false,
        arguments: [{ name: 'account', required: true, acceptedValues: [] }],
        metadata: [],
      },
    ],
    arguments: [],
    commands: [{ name: 'list', description: 'Lists sessions.', hidden: false, options: [], arguments: [], commands: [], exitCodes: [] }],
    exitCodes: [],
    metadata: [
      {
        name: 'root-command',
        value: [
          { code: 0, description: 'success' },
          { code: 4, description: 'No session was started.' },
        ],
      },
    ],
  },
}

const WITH_JSON: OpenCliTemplate = {
  opencli: '0.1',
  info: { title: 'tool' },
  command: {
    name: 'tool',
    description: 'Reads items.',
    hidden: false,
    options: [{ name: '--json', aliases: [], description: 'Print JSON.', hidden: false, required: false, arguments: [], metadata: [] }],
    arguments: [],
    commands: [
      {
        name: 'view',
        description: 'Prints one item.',
        hidden: false,
        options: [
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
        commands: [],
        exitCodes: [],
      },
    ],
    exitCodes: [],
    metadata: [],
  },
}

const CHAT_HELP = `Usage: chat [global options] [command] [options]

Talks.

With no command: Starts a session.

Commands:
  list  Lists sessions.

Options:
  [--topic <topic>]  What to talk about.

Global options:
  [--account <account>]  The account.
  -h, --help             Print this help.
  --version              Print the version.
  --opencli              Print the OpenCLI document.

Exit codes:
  0  success
  4  No session was started.
`

const CHAT_LIST_HELP = `Usage: chat [global options] list [options]

Lists sessions.

Global options:
  [--account <account>]  The account.
  -h, --help             Print this help.
  --version              Print the version.
  --opencli              Print the OpenCLI document.
`

describe('help', () => {
  it('--help shows an input that may be left out in square brackets and shows a default', () => {
    expect(helpText(OPENCLI, ['calls', 'get', '--help'])).toBe(GET_HELP)
  })

  it('the usage line shows the global options before the command', () => {
    expect(helpText(OPENCLI, ['calls', 'list', '--help'])).toContain('Usage: calls [global options] calls list [options] <account>\n')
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

  it('--help lists the exit codes of the command with their failure kinds', () => {
    expect(helpText(NOTES, ['add', '--help'])).toContain(EXIT_CODES)
  })

  it('--help leaves out a hidden command', () => {
    expect(helpText(WITH_HIDDEN, ['--help'])).toBe(STORE_HELP)
  })

  it('--help of a command leaves out its hidden option and its hidden argument', () => {
    expect(helpText(WITH_HIDDEN, ['put', '--help'])).toBe(PUT_HELP)
  })

  it('a description of two lines is indented to the column of its first line', () => {
    expect(helpText(NOTES, ['--help'])).toBe(NOTES_HELP)
  })

  it('a description with an empty line keeps it empty and puts the default after the last line', () => {
    expect(helpText(NOTES, ['add', '--help'])).toContain(ARGUMENTS_AND_OPTIONS)
  })

  it('--help shows a positional that takes the remaining words with three dots', () => {
    expect(helpText(WITH_LISTS, ['drop', '--help'])).toContain(DROP_HELP)
  })

  it('--help shows a positional that takes the remaining words and may be left out in brackets', () => {
    expect(helpText(WITH_LISTS, ['show', '--help'])).toContain(SHOW_HELP)
  })

  it('--help marks an option that may be repeated with three dots', () => {
    expect(helpText(WITH_ALIASES, ['all', '--help'])).toContain('  [--label <labels>]...           A label. One of: new, old.\n')
  })

  it('--help lists every flag of an option, after one of its aliases', () => {
    expect(helpText(WITH_ALIASES, ['-o', 'out.txt', 'all', '--help'])).toBe(ALIASES_HELP)
  })

  it('--help finds the command after a value with an equals sign', () => {
    expect(helpText(WITH_ALIASES, ['--output=out.txt', 'all', '--help'])).toBe(ALIASES_HELP)
  })

  it('--help with no command prints the help of the whole cli', () => {
    expect(helpText(OPENCLI, ['--help'])).toBe(ROOT_HELP)
  })

  it('--help with no command lists the options of the root command', () => {
    expect(helpText(WITH_ROOT_COMMAND, ['--topic', 'list', '--help'])).toBe(CHAT_HELP)
  })

  it('--help of a command leaves out the options of the root command', () => {
    expect(helpText(WITH_ROOT_COMMAND, ['list', '--help'])).toBe(CHAT_LIST_HELP)
  })

  it('the help of a command with a flag spelled like the json switch says that the switch goes before the command words', () => {
    expect(helpText(WITH_JSON, ['view', '--help'])).toContain('Print JSON. Only before the command words.')
  })

  it('the help of the whole cli says that the switch goes before the command words when the root command has a flag spelled like it', () => {
    expect(
      helpText(
        {
          ...WITH_JSON,
          command: {
            ...WITH_JSON.command,
            options: [
              {
                name: '--json',
                aliases: [],
                description: 'Which fields.',
                hidden: false,
                required: false,
                arguments: [{ name: 'fields', required: true, acceptedValues: [] }],
                metadata: [{ name: 'root-command', value: true }],
              },
              ...WITH_JSON.command.options,
            ],
          },
        },
        ['--help'],
      ),
    ).toContain('Print JSON. Only before the command words.')
  })

  it('the help of the whole cli says nothing of the place of the json switch', () => {
    expect(helpText(WITH_JSON, ['--help'])).toContain('Print JSON.\n')
  })

  it('--help with no command lists the exit codes of the root command', () => {
    expect(helpText(WITH_ROOT_COMMAND, ['--help'])).toContain('\nExit codes:\n  0  success\n  4  No session was started.\n')
  })

  it('the usage line shows the command as optional when there is a root command', () => {
    expect(helpText(WITH_ROOT_COMMAND, ['--help'])).toContain('Usage: chat [global options] [command] [options]\n')
  })

  it('a command word after an option of the root command does not change the help, which is that of the whole cli', () => {
    expect(helpText(WITH_ROOT_COMMAND, ['--topic', 'music', 'list', '--help'])).toBe(CHAT_HELP)
  })

  it('a command word after an option does not change the command whose help is printed', () => {
    expect(
      helpText(
        {
          ...WITH_JSON,
          command: {
            ...WITH_JSON.command,
            commands: [
              {
                name: 'log',
                description: 'Prints the log.',
                hidden: false,
                options: [
                  { name: '--all', aliases: [], description: 'Every line.', hidden: false, required: false, arguments: [], metadata: [] },
                ],
                arguments: [],
                commands: [
                  { name: 'clear', description: 'Clears the log.', hidden: false, options: [], arguments: [], commands: [], exitCodes: [] },
                ],
                exitCodes: [{ code: 0, description: 'success' }],
              },
            ],
          },
        },
        ['log', '--all', 'clear', '--help'],
      ),
    ).toContain('Usage: tool [global options] log [command] [options]\n')
  })

  it('the usage line shows the command as optional when the command above it runs by itself', () => {
    expect(
      helpText(
        {
          ...WITH_JSON,
          command: {
            ...WITH_JSON.command,
            commands: [
              {
                name: 'log',
                description: 'Prints the log.',
                hidden: false,
                options: [],
                arguments: [],
                commands: [
                  { name: 'clear', description: 'Clears the log.', hidden: false, options: [], arguments: [], commands: [], exitCodes: [] },
                ],
                exitCodes: [{ code: 0, description: 'success' }],
              },
            ],
          },
        },
        ['log', '--help'],
      ),
    ).toContain('Usage: tool [global options] log [command] [options]\n')
  })

  it('the usage line shows the command as required when the command above it is a group', () => {
    expect(helpText(OPENCLI, ['calls', '--help'])).toContain('Usage: calls [global options] calls <command> [options]\n')
  })

  it('a flag of the runtime before the command words leaves the command its help', () => {
    expect(helpText(WITH_ROOT_COMMAND, ['--help', '--account=acme', 'list'])).toBe(CHAT_LIST_HELP)
  })
})
