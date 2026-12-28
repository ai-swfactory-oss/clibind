import { describe, expect, it } from 'vitest'

import { runCalls, runCallsWith } from '../tests/calls'

const CONFIGS = [{ account: 'acme', timeout: 30 }]

describe('a failed operation', () => {
  it('a failure of the kind not-found, declared as 3, writes its message to stderr, writes nothing to stdout and exits 3', async () => {
    expect(await runCalls(['numbers', 'release', '+1'])).toStrictEqual({
      exitCodes: [3],
      output: [{ stream: 'stderr', text: 'there is no number +1\n' }],
      configs: CONFIGS,
    })
  })

  it('a failure whose kind declares no code writes its message to stderr and exits 1', async () => {
    expect(await runCalls(['numbers', 'release', '+15550199'])).toStrictEqual({
      exitCodes: [1],
      output: [{ stream: 'stderr', text: 'the exchange is offline\n' }],
      configs: CONFIGS,
    })
  })

  it('a failure in the json form writes its kind, message and other fields under error to stderr', async () => {
    expect(await runCalls(['calls', 'get', 'call-9'])).toStrictEqual({
      exitCodes: [3],
      output: [{ stream: 'stderr', text: '{"error":{"kind":"not-found","message":"there is no call call-9","id":"call-9"}}\n' }],
      configs: CONFIGS,
    })
  })

  it('a failure keeps its exit code when stderr is closed', async () => {
    const run = await runCallsWith(['numbers', 'release', '+1'], {
      env: { CALLS_ACCOUNT: 'acme', CALLS_TIMEOUT: '30' },
      closed: ['stderr'],
      version: { kind: 'no-version' },
    })

    expect(run).toStrictEqual({ exitCodes: [3], output: [], configs: CONFIGS })
  })
})
