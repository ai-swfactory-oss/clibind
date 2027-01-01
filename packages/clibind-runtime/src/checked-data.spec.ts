import type { Result } from '@ai-swfactory-oss/fp'
import { describe, expectTypeOf, it } from 'vitest'

import type { Checked, ConfigFrom } from './checked-data'
import type { CommandFailure } from './ending'
import type { GivenOrAbsent } from './presence'

interface NotFound extends CommandFailure {
  readonly kind: 'not-found'
}

interface Sdk {
  readonly list: (request: {
    readonly since: GivenOrAbsent<string>
    readonly state: 'open' | 'closed'
  }) => Promise<Result<number, NotFound>>
  readonly get: (id: string, options: { readonly details: boolean }) => Promise<Result<number, NotFound>>
  readonly find: (request: { readonly labels: readonly string[]; readonly pages: readonly number[] }) => Promise<Result<number, NotFound>>
  readonly names: () => Promise<Result<readonly string[], NotFound>>
  readonly follow: () => AsyncIterable<Result<number, NotFound>>
}

interface Since {
  readonly 'optional-string': { readonly flag: string; readonly description: string }
}

interface State {
  readonly choice: {
    readonly flag: string
    readonly description: string
    readonly values: { readonly open: object; readonly closed: object }
  }
}

interface OneCommand<Operation extends string, Command> {
  readonly commands: Readonly<Record<Operation, { readonly run: Command & { readonly description: string } }>>
}

type RunOf<Operation extends 'list' | 'get' | 'find' | 'names' | 'follow', Command> = Checked<
  OneCommand<Operation, Command>,
  Sdk
>['commands'][Operation]['run']

describe('a CLI file that matches the SDK', () => {
  it('a command with no words that fills its operation is accepted as it is', () => {
    expectTypeOf<
      Checked<{ readonly commands: { readonly names: { readonly '': { readonly description: string } } } }, Sdk>['commands']['names']['']
    >().toEqualTypeOf<{ readonly description: string }>()
  })

  it('a command with no words whose field the operation does not take is refused naming it', () => {
    expectTypeOf<
      Checked<
        {
          readonly commands: { readonly list: { readonly '': { readonly description: string; readonly input: { readonly from: Since } } } }
        },
        Sdk
      >['commands']['list']['']
    >().toEqualTypeOf<'the operation list has no field from'>()
  })

  it('a command that fills its operation is accepted as it is', () => {
    expectTypeOf<RunOf<'list', { input: { since: Since; state: State }; exits: { 'not-found': number } }>>().toEqualTypeOf<
      { input: { since: Since; state: State }; exits: { 'not-found': number } } & { readonly description: string }
    >()
  })

  it('an input with more than one flag is accepted as it is', () => {
    expectTypeOf<
      RunOf<'list', { input: { since: { 'optional-string': { flag: string; aliases: string[]; description: string } }; state: State } }>
    >().toEqualTypeOf<
      { input: { since: { 'optional-string': { flag: string; aliases: string[]; description: string } }; state: State } } & {
        readonly description: string
      }
    >()
  })

  it('a list fills a field that takes a list', () => {
    expectTypeOf<
      RunOf<
        'find',
        { input: { labels: { choices: { description: string; values: { new: object } } }; pages: { numbers: { description: string } } } }
      >
    >().toEqualTypeOf<
      { input: { labels: { choices: { description: string; values: { new: object } } }; pages: { numbers: { description: string } } } } & {
        readonly description: string
      }
    >()
  })

  it('a command that fills two arguments is accepted as it is', () => {
    expectTypeOf<
      RunOf<'get', { input: { '0': { string: { description: string } }; '1': { details: { constant: { value: boolean } } } } }>
    >().toEqualTypeOf<
      { input: { '0': { string: { description: string } }; '1': { details: { constant: { value: boolean } } } } } & {
        readonly description: string
      }
    >()
  })

  it('the globals are the config, by their fields', () => {
    expectTypeOf<
      ConfigFrom<{ globals: { auth: { token: { string: { description: string } } }; color: { switch: { description: string } } } }>
    >().toEqualTypeOf<{ readonly auth: { readonly token: string }; readonly color: boolean }>()
  })
})

describe('a CLI file that does not match the SDK is refused naming the operation', () => {
  it('an operation the SDK does not have', () => {
    expectTypeOf<Checked<OneCommand<'search', object>, Sdk>['commands']['search']>().toEqualTypeOf<'the sdk has no operation search'>()
  })

  it('a field the operation does not take', () => {
    expectTypeOf<
      RunOf<'list', { input: { since: Since; state: State; until: Since } }>
    >().toEqualTypeOf<'the operation list has no field until'>()
  })

  it('an input type the field does not take', () => {
    expectTypeOf<
      RunOf<'list', { input: { since: { number: { description: string } }; state: State } }>
    >().toEqualTypeOf<'the input does not fill what the operation list takes'>()
  })

  it('a list for a field that takes one value, and one value for a field that takes a list', () => {
    expectTypeOf<
      | RunOf<'list', { input: { since: { strings: { description: string } }; state: State } }>
      | RunOf<'find', { input: { labels: { string: { description: string } }; pages: { numbers: { description: string } } } }>
    >().toEqualTypeOf<'the input does not fill what the operation list takes' | 'the input does not fill what the operation find takes'>()
  })

  it('a choice with a word the field does not take', () => {
    expectTypeOf<
      RunOf<'list', { input: { since: Since; state: { choice: { description: string; values: { open: object; shut: object } } } } }>
    >().toEqualTypeOf<'the input does not fill what the operation list takes'>()
  })

  it('a required field with no value', () => {
    expectTypeOf<RunOf<'list', { input: { state: State } }>>().toEqualTypeOf<'the input does not fill what the operation list takes'>()
  })

  it('a failure the operation does not have', () => {
    expectTypeOf<RunOf<'names', { exits: { offline: number } }>>().toEqualTypeOf<'the operation names cannot fail with offline'>()
  })

  it('lines from an operation that returns no list of strings', () => {
    expectTypeOf<
      RunOf<
        'get',
        {
          output: { lines: object }
          input: { '0': { string: { description: string } }; '1': { details: { constant: { value: boolean } } } }
        }
      >
    >().toEqualTypeOf<'the operation get does not return a list of strings'>()
  })

  it('a stream from an operation that returns one result', () => {
    expectTypeOf<
      RunOf<'names', { output: { 'json-stream': object } }>
    >().toEqualTypeOf<'the operation names does not return a stream of results'>()
  })

  it('a line stream whose items are not strings', () => {
    expectTypeOf<
      RunOf<'follow', { output: { 'line-stream': object } }>
    >().toEqualTypeOf<'an item of the operation follow is not a string'>()
  })
})
