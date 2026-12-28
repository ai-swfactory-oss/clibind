import { describe, expect, it } from 'vitest'

import { callOf, CALLS_MAPPING, CALLS_SDK, callsTree, LIST, listWith, refusalOf } from '../tests/calls'
import { compile, type CompileCall } from './compile'
import type { CompileResult } from './diagnostic'

const compiled = (call: CompileCall): CompileResult => compile(callsTree(CALLS_SDK), call)

describe('a mapping that disagrees with its sdk', () => {
  it('a command naming an operation the sdk does not have is refused naming the command and the operation', () => {
    expect(compiled(listWith({ operation: ['calls', 'search'] }))).toStrictEqual(
      refusalOf(["the command 'calls list' names the operation calls.search, which the sdk does not have"]),
    )
  })

  it('an input naming a field the operation does not take is refused naming the command and the field', () => {
    const until = { kind: 'option', flag: '--until', field: ['filter', 'until'], type: 'string', description: 'Last day.' } as const

    expect(compiled(listWith({ input: [...LIST.input, until] }))).toStrictEqual(
      refusalOf(["the command 'calls list' fills the field filter.until, which the operation calls.list does not take"]),
    )
  })

  it('an input whose type the field does not hold is refused naming the command and the field', () => {
    const since = { kind: 'option', flag: '--since', field: ['filter', 'since'], type: 'number', description: 'First day.' } as const

    expect(compiled(listWith({ input: [since] }))).toStrictEqual(
      refusalOf(["the command 'calls list' cannot fill the field filter.since: Type 'number' does not satisfy the constraint 'string'."]),
    )
  })

  it('an operation that returns a bare promise is refused naming its declared return type', () => {
    expect(compiled(listWith({ operation: ['calls', 'count'], input: [], constants: [], exits: {} }))).toStrictEqual(
      refusalOf([
        "the command 'calls list' names the operation calls.count, which must return Promise<Result<T, F>> with kind and message in F: Type 'Promise<number>' does not satisfy the constraint 'Promise<Ok<unknown> | Err<Failure>>'.",
      ]),
    )
  })

  it('an exits entry naming a kind the operation cannot fail with is refused naming the command and the kind', () => {
    expect(compiled(listWith({ exits: { offline: 4 } }))).toStrictEqual(
      refusalOf(["the command 'calls list' declares an exit code for the failure offline, which the operation calls.list cannot return"]),
    )
  })

  it('a global option naming a field the config does not have is refused naming the flag and the field', () => {
    const globals = [{ flag: '--region', env: 'CALLS_REGION', field: ['region'], type: 'string', description: 'The region.' }] as const

    expect(compiled(callOf({ ...CALLS_MAPPING, globals }))).toStrictEqual(
      refusalOf(["the global option --region fills the field region, which the sdk's config does not have"]),
    )
  })

  it('a create that returns the sdk itself is refused naming what it returns', () => {
    const tree = callsTree(CALLS_SDK.replace('Result<CallsSdk, BadAccount>', 'CallsSdk'))

    expect(compile(tree, callOf(CALLS_MAPPING))).toStrictEqual(
      refusalOf([
        "the sdk's createCalls must return Result<Sdk, F> with kind and message in F: Type 'CallsSdk' does not satisfy the constraint 'Ok<unknown> | Err<Failure>'.",
      ]),
    )
  })
})

describe('a mapping that is wrong by itself', () => {
  it('an exit code of 0, -1 or 126 is refused naming the command and the kind', () => {
    expect([0, -1, 126].map(code => compiled(listWith({ exits: { 'not-found': code } })))).toStrictEqual(
      ['0', '-1', '126'].map(code =>
        refusalOf([`the command 'calls list' exits ${code} for the failure not-found: a code is an integer from 1 to 125`]),
      ),
    )
  })

  it('a mapping declaring --help, -h, --version or --opencli is refused naming the flag', () => {
    const flags = ['--help', '-h', '--version', '--opencli']

    expect(
      flags.map(flag =>
        compiled(listWith({ input: [{ kind: 'option', flag, field: ['filter', 'since'], type: 'string', description: 'First day.' }] })),
      ),
    ).toStrictEqual(flags.map(flag => refusalOf([`the flag ${flag} belongs to the runtime`])))
  })

  it('a field outside the declared arguments is refused naming the command and the field', () => {
    expect(compiled(listWith({ arguments: ['filter'] }))).toStrictEqual(
      refusalOf(["the command 'calls list' fills the field options.details, which is in none of its arguments filter"]),
    )
  })

  it('a group with no description is refused naming the group', () => {
    expect(compiled(callOf({ ...CALLS_MAPPING, groups: {} }))).toStrictEqual(refusalOf(["the group 'calls' has no description"]))
  })
})
