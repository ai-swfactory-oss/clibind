import { describe, expect, it } from 'vitest'

import { runCalls } from '../tests/calls'

const LIST_HELP = `Usage: calls calls list [options] <account>

Lists calls.

Arguments:
  account  Whose calls.

Options:
  --limit <limit>  How many calls.
  --missed         Only missed calls.

Global options:
  --account <account>  The account to read.
  --timeout <timeout>  Seconds to wait.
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
  --timeout <timeout>  Seconds to wait.
  -h, --help           Print this help.
  --version            Print the version.
  --opencli            Print the OpenCLI document.
`

const helpRun = (text: string): unknown => ({ exitCodes: [0], output: [{ stream: 'stdout', text }], configs: [] })

describe('help', () => {
  it('--help and -h print the help of the matched command, exit 0 and create no sdk', async () => {
    const runs = await Promise.all([runCalls(['--account', 'acme', 'calls', 'list', '--help']), runCalls(['calls', 'list', '-h'])])

    expect(runs).toStrictEqual([helpRun(LIST_HELP), helpRun(LIST_HELP)])
  })

  it('--help with no command prints the help of the whole cli', async () => {
    expect(await runCalls(['--help'])).toStrictEqual(helpRun(ROOT_HELP))
  })
})
