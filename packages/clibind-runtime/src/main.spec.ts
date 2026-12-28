import { describe, expect, it } from 'vitest'

import { runCalls, runCallsWith } from '../tests/calls'

const CONFIGS = [{ account: 'acme', timeout: 30 }]

describe('main', () => {
  it('main records its exit code in a memory own process', async () => {
    expect(await runCalls(['numbers', 'release', '+15550100'])).toStrictEqual({ exitCodes: [0], output: [], configs: CONFIGS })
  })

  it('a lines result is written to stdout as one line per string', async () => {
    expect(await runCalls(['numbers', 'list'])).toStrictEqual({
      exitCodes: [0],
      output: [{ stream: 'stdout', text: '+15550100\n+15550101\n' }],
      configs: CONFIGS,
    })
  })

  it('a number option given a non-number writes the usage message to stderr, exits 64 and calls no operation', async () => {
    expect(await runCalls(['calls', 'list', 'acme', '--limit', 'five'])).toStrictEqual({
      exitCodes: [64],
      output: [{ stream: 'stderr', text: "the option --limit takes a number, not 'five'\n" }],
      configs: [],
    })
  })

  it('a createSdk that refuses its config writes the message to stderr and exits 64', async () => {
    expect(await runCalls(['calls', '--account', 'closed'])).toStrictEqual({
      exitCodes: [64],
      output: [{ stream: 'stderr', text: 'the account closed cannot be used\n' }],
      configs: [{ account: 'closed', timeout: 30 }],
    })
  })

  it('an operation whose promise rejects writes the fixed defect message to stderr and exits 1', async () => {
    expect(await runCalls(['calls', 'crash'])).toStrictEqual({
      exitCodes: [1],
      output: [{ stream: 'stderr', text: 'the command stopped on an unexpected error\n' }],
      configs: CONFIGS,
    })
  })

  it('a broken pipe while writing a result exits 141', async () => {
    const run = await runCallsWith(['calls'], {
      env: { CALLS_ACCOUNT: 'acme', CALLS_TIMEOUT: '30' },
      closed: ['stdout'],
      version: { kind: 'no-version' },
    })

    expect(run).toStrictEqual({ exitCodes: [141], output: [], configs: CONFIGS })
  })
})
