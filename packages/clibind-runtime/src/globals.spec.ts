import { describe, expect, it } from 'vitest'

import { type CallsRun, runCallsWith } from '../tests/calls'
import type { Env } from './globals'

const runWith = (argv: readonly string[], env: Env): Promise<CallsRun> =>
  runCallsWith(argv, { env, closed: [], version: { kind: 'no-version' } })

describe('the global options', () => {
  it('createSdk receives the account from the flag, or from the environment when the flag is absent', async () => {
    const env = { CALLS_ACCOUNT: 'from-env', CALLS_TIMEOUT: '30' }

    const runs = await Promise.all([
      runWith(['numbers', '--account', 'from-flag', 'release', '+15550100'], env),
      runWith(['numbers', 'release', '+15550100'], env),
    ])

    expect(runs).toStrictEqual([
      { exitCodes: [0], output: [], configs: [{ account: 'from-flag', timeout: 30 }] },
      { exitCodes: [0], output: [], configs: [{ account: 'from-env', timeout: 30 }] },
    ])
  })

  it.each([
    {
      argv: ['calls'],
      env: { CALLS_TIMEOUT: '30' },
      text: 'the global option --account is missing: pass --account or set CALLS_ACCOUNT\n',
    },
    {
      argv: ['calls'],
      env: { CALLS_ACCOUNT: 'acme', CALLS_TIMEOUT: 'soon' },
      text: "the global option --timeout takes a number, not 'soon'\n",
    },
    {
      argv: ['calls', '--account'],
      env: { CALLS_ACCOUNT: 'acme', CALLS_TIMEOUT: '30' },
      text: 'the global option --account needs a value\n',
    },
  ])('a global option that is missing or mistyped is a usage error and creates no sdk: $text', async ({ argv, env, text }) => {
    expect(await runWith(argv, env)).toStrictEqual({ exitCodes: [64], output: [{ stream: 'stderr', text }], configs: [] })
  })
})
