import { describe, expect, it } from 'vitest'

import { runCalls, runCallsWith } from '../tests/calls'
import { openCliText } from './opencli'

describe('the version', () => {
  it('--version prints the version to stdout, exits 0 and creates no sdk', async () => {
    expect(await runCalls(['--version'])).toStrictEqual({
      exitCodes: [0],
      output: [{ stream: 'stdout', text: '1.2.3\n' }],
      configs: [],
    })
  })

  it.each(['--version', '--opencli'])('%s with no version to print writes to stderr, exits 1 and creates no sdk', async flag => {
    expect(await runCallsWith([flag], { env: {}, closed: [], version: { kind: 'no-version' } })).toStrictEqual({
      exitCodes: [1],
      output: [{ stream: 'stderr', text: "the cli's own package.json has no version\n" }],
      configs: [],
    })
  })

  it('the OpenCLI document holds the template with the version in its info', () => {
    const command = { name: 'calls', description: 'Reads phone calls.', options: [], arguments: [], commands: [], exitCodes: [] }

    expect(JSON.parse(openCliText({ opencli: '0.1', info: { title: 'calls' }, command }, '7.8.9'))).toStrictEqual({
      opencli: '0.1',
      info: { title: 'calls', version: '7.8.9' },
      command,
    })
  })
})
