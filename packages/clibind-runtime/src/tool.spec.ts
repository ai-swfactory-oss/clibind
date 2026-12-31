import type { Result } from '@ai-swfactory-oss/fp'
import { describe, expectTypeOf, it } from 'vitest'

import type { PorcelainEntry } from './output'
import type { GivenOrAbsent } from './presence'
import type { Tool } from './tool'
import type { ToolFailure } from './tool-failure'

interface OneOperation<Operation> {
  readonly operations: { readonly run: Operation }
}

type RunOf<Operation> = Tool<OneOperation<Operation>>['run']

interface Limit {
  readonly number: { readonly flag: string; readonly description: string }
}

interface Since {
  readonly 'optional-string': { readonly flag: string; readonly description: string }
}

interface Order {
  readonly choice: {
    readonly flag: string
    readonly description: string
    readonly values: { readonly date: object; readonly topo: object }
  }
}

interface Merges {
  readonly switch: { readonly flag: string; readonly description: string }
}

describe('an operation of a tool file, as a function', () => {
  it('an operation with no input takes no argument', () => {
    expectTypeOf<Parameters<RunOf<{ output: { lines: object } }>>>().toEqualTypeOf<[]>()
  })

  it('an operation takes its inputs by name, each with its type', () => {
    expectTypeOf<
      Parameters<RunOf<{ input: { limit: Limit; since: Since; order: Order; merges: Merges }; output: { lines: object } }>>
    >().toEqualTypeOf<
      [
        {
          readonly limit: number
          readonly since: GivenOrAbsent<string>
          readonly order: 'date' | 'topo'
          readonly merges: boolean
        },
      ]
    >()
  })

  it('the lines parser gives a list of strings', () => {
    expectTypeOf<ReturnType<RunOf<{ output: { lines: object } }>>>().toEqualTypeOf<Promise<Result<readonly string[], ToolFailure<never>>>>()
  })

  it('the porcelain-v2 parser gives its entries', () => {
    expectTypeOf<ReturnType<RunOf<{ output: { 'porcelain-v2': object } }>>>().toEqualTypeOf<
      Promise<Result<readonly PorcelainEntry[], ToolFailure<never>>>
    >()
  })

  it('the exit-code parser gives true or false', () => {
    expectTypeOf<ReturnType<RunOf<{ output: { 'exit-code': object } }>>>().toEqualTypeOf<Promise<Result<boolean, ToolFailure<never>>>>()
  })

  it('the names of the exits are kinds of its failure', () => {
    expectTypeOf<ReturnType<RunOf<{ output: { lines: object }; exits: { 'not-a-repository': number } }>>>().toEqualTypeOf<
      Promise<Result<readonly string[], ToolFailure<'not-a-repository'>>>
    >()
  })
})
