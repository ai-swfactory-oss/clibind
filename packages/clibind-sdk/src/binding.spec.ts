import { describe, expect, it } from 'vitest'

import { bind, type GlobalOptions } from './binding'

interface CallsConfig {
  readonly account: string
  readonly timeout: number
}

interface CallsSdk {
  readonly calls: {
    readonly get: (data: { readonly id: string }) => Promise<string>
  }
}

describe('a binding declares global options for the sdk config', () => {
  it('a binding declares one global option per sdk config field, each with a required flag, env variable, config field and type', () => {
    const binding = bind<CallsSdk, CallsConfig>(
      {
        create: 'createCallsSdk',
        globals: {
          account: { flag: '--account', env: 'CALLS_ACCOUNT', field: 'account', type: 'string' },
          timeout: { flag: '--timeout', env: 'CALLS_TIMEOUT', field: 'timeout', type: 'number' },
        },
      },
      op => [
        op(api => api.calls.get, {
          command: ['calls', 'get'],
          input: [{ kind: 'positional', field: 'id', type: 'string' }],
          output: { parser: 'json' },
        }),
      ],
    )

    expect(binding.sdk.globals).toEqual({
      account: { flag: '--account', env: 'CALLS_ACCOUNT', field: 'account', type: 'string' },
      timeout: { flag: '--timeout', env: 'CALLS_TIMEOUT', field: 'timeout', type: 'number' },
    })
  })
})

describe('a clibind binding is written in Form 1, selector lambdas through identity helpers', () => {
  interface CallsConfig {
    readonly account: string
  }

  const CALLS_GLOBALS: GlobalOptions<CallsConfig> = {
    account: { flag: '--account', env: 'CALLS_ACCOUNT', field: 'account', type: 'string' },
  }

  interface Call {
    readonly id: string
    readonly from: string
  }

  interface CallsSdk {
    readonly calls: {
      readonly list: (data: { readonly account: string }) => Promise<readonly Call[]>
      readonly get: (data: { readonly id: string }) => Promise<Call>
    }
    readonly numbers: {
      readonly release: (data: { readonly number: string }) => Promise<void>
    }
  }

  it('a Form 1 binding over three operations of the fixture sdk type-checks', () => {
    const binding = bind<CallsSdk, CallsConfig>({ create: 'createCallsSdk', globals: CALLS_GLOBALS }, op => [
      op(api => api.calls.list, {
        command: ['calls', 'list'],
        input: [{ kind: 'positional', field: 'account', type: 'string' }],
        output: { parser: 'json' },
      }),
      op(api => api.calls.get, {
        command: ['calls', 'get'],
        input: [{ kind: 'positional', field: 'id', type: 'string' }],
        output: { parser: 'json' },
      }),
      op(api => api.numbers.release, {
        command: ['numbers', 'release'],
        input: [{ kind: 'positional', field: 'number', type: 'string' }],
        output: { parser: 'exit-code' },
      }),
    ])

    expect(binding.operations.map(operation => operation.model.command)).toEqual([
      ['calls', 'list'],
      ['calls', 'get'],
      ['numbers', 'release'],
    ])
  })
})
