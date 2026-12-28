import { describe, expect, it } from 'vitest'

import { runCalls } from '../tests/calls'

const CONFIGS = [{ account: 'acme', timeout: 30 }]

const usageErrorOf = (text: string): unknown => ({ exitCodes: [64], output: [{ stream: 'stderr', text }], configs: [] })

describe('a command', () => {
  it('a command declaring a string positional, a number option and a switch receives those values with those types', async () => {
    expect(await runCalls(['calls', 'list', '42', '--limit', '5', '--missed'])).toStrictEqual({
      exitCodes: [0],
      output: [{ stream: 'stdout', text: '{"account":"42","limit":5,"missed":true}\n' }],
      configs: CONFIGS,
    })
  })

  it('a switch that is not given is false', async () => {
    expect(await runCalls(['calls', 'list', 'acme', '--limit', '5'])).toStrictEqual({
      exitCodes: [0],
      output: [{ stream: 'stdout', text: '{"account":"acme","limit":5,"missed":false}\n' }],
      configs: CONFIGS,
    })
  })

  it('with commands calls and calls list declared, argv calls list runs calls list', async () => {
    expect(await runCalls(['calls', 'list', 'acme', '--limit', '1'])).toStrictEqual({
      exitCodes: [0],
      output: [{ stream: 'stdout', text: '{"account":"acme","limit":1,"missed":false}\n' }],
      configs: CONFIGS,
    })
  })

  it('with commands calls and calls list declared, argv calls runs calls', async () => {
    expect(await runCalls(['calls'])).toStrictEqual({
      exitCodes: [0],
      output: [{ stream: 'stdout', text: '2\n' }],
      configs: CONFIGS,
    })
  })

  it('calls get -- -call-1 passes -call-1 as the id', async () => {
    expect(await runCalls(['calls', 'get', '--', '-call-1'])).toStrictEqual({
      exitCodes: [0],
      output: [{ stream: 'stdout', text: '{"id":"-call-1"}\n' }],
      configs: CONFIGS,
    })
  })

  it('after a double dash a flag of the runtime and a global flag are positionals', async () => {
    expect(await Promise.all([runCalls(['calls', 'get', '--', '--help']), runCalls(['calls', 'get', '--', '--account'])])).toStrictEqual([
      {
        exitCodes: [3],
        output: [{ stream: 'stderr', text: '{"error":{"kind":"not-found","message":"there is no call --help","id":"--help"}}\n' }],
        configs: CONFIGS,
      },
      {
        exitCodes: [3],
        output: [{ stream: 'stderr', text: '{"error":{"kind":"not-found","message":"there is no call --account","id":"--account"}}\n' }],
        configs: CONFIGS,
      },
    ])
  })

  it.each([
    { argv: ['calls', 'list', '--limit', '5'], text: 'the argument <account> is missing\n' },
    { argv: ['calls', 'get', 'call-1', 'call-2'], text: "the argument 'call-2' is unexpected\n" },
    { argv: ['calls', 'list', 'acme'], text: 'the option --limit is missing\n' },
    { argv: ['calls', 'list', 'acme', '--limit'], text: 'the option --limit needs a value\n' },
    { argv: ['calls', 'get', 'call-1', '--verbose'], text: 'the option --verbose is unknown\n' },
    { argv: ['numbers', 'delete', '+1'], text: "no command matches 'numbers delete +1'\n" },
  ])('an argv that does not fit is a usage error and creates no sdk: $text', async ({ argv, text }) => {
    expect(await runCalls(argv)).toStrictEqual(usageErrorOf(text))
  })
})
