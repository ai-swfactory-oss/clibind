import type { Result } from '@ai-swfactory-oss/fp'
import type { AttachedEnding } from '@ai-swfactory-oss/process'
import { describe, expectTypeOf, it } from 'vitest'

import type { Checked, ConfigFrom } from './checked-data'
import type { CommandFailure } from './ending'
import type { DataValue } from './json-tree'
import type { GivenOrAbsent } from './presence'

interface NotFound extends CommandFailure {
  readonly kind: 'not-found'
}

interface Verdict {
  readonly ok: boolean
  readonly report: { readonly state: 'clean' | 'blocked' }
}

interface Audit {
  readonly findings: readonly string[]
  readonly title: string
  readonly range: readonly [number, number]
  readonly owner: { readonly length: 1 | 2 } | readonly string[]
  readonly rows: readonly ({ readonly length: number } | readonly string[])[]
  readonly pages: readonly [readonly string[], readonly string[]]
}

interface Page {
  readonly lines: readonly string[]
  readonly total: number
  readonly calls: readonly { readonly id: string; readonly missed: boolean; readonly caller: { readonly name: string } }[]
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
  readonly page: () => Promise<Result<Page, NotFound>>
  readonly verify: () => Promise<Result<Verdict, NotFound>>
  readonly audit: () => Promise<Result<Audit, NotFound>>
  readonly open: () => Promise<Result<AttachedEnding, NotFound>>
  readonly isOpen: () => Promise<Result<boolean, NotFound>>
  readonly merge: (request: {
    readonly base: PathOrContent
    readonly schema: GivenOrAbsent<PathOrContent>
    readonly sources: readonly PathOrContent[]
  }) => Promise<Result<number, NotFound>>
  readonly note: (text: string) => Promise<Result<number, NotFound>>
  readonly store: (path: string, value: DataValue) => Promise<Result<number, NotFound>>
  readonly session: { readonly end: () => Promise<Result<null, NotFound>>; readonly stop: () => void }
}

type PathOrContent = { readonly kind: 'path'; readonly path: string } | { readonly kind: 'content'; readonly text: string }

interface FromStdin {
  readonly stdin: object
  readonly description: string
}

interface Described {
  readonly description: string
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

interface TextOf<Line> {
  readonly output: { readonly text: { readonly each: { readonly calls: object }; readonly line: readonly Line[] } }
}

interface Code {
  readonly code: number
  readonly description: string
}

interface OptionalSdk {
  readonly maybe?: () => Result<null, NotFound>
  readonly extra?: { readonly end: () => Result<null, NotFound> }
}

type CloseOf<Close> = Checked<{ readonly close: Close; readonly commands: object }, Sdk>['close']

type RunOf<Operation extends keyof Sdk, Command> = Checked<OneCommand<Operation, Command>, Sdk>['commands'][Operation]['run']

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

  it('the child-ending form over an operation that returns how a child ended is accepted as it is', () => {
    expectTypeOf<RunOf<'open', { output: { 'child-ending': object } }>>().toEqualTypeOf<
      { output: { 'child-ending': object } } & { readonly description: string }
    >()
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

  it('a text form whose fields are texts, numbers or booleans of the item is accepted as it is', () => {
    expectTypeOf<
      RunOf<'page', TextOf<{ field: { id: object } } | { text: string } | { field: { caller: { name: object } } }>>
    >().toEqualTypeOf<
      TextOf<{ field: { id: object } } | { text: string } | { field: { caller: { name: object } } }> & { readonly description: string }
    >()
  })

  it('the parts of an imported file, which all have the keys of each other, are accepted as they are', () => {
    expectTypeOf<
      RunOf<'page', TextOf<{ field: { id: object; missed?: undefined }; text?: undefined } | { text: string; field?: undefined }>>
    >().toEqualTypeOf<
      TextOf<{ field: { id: object; missed?: undefined }; text?: undefined } | { text: string; field?: undefined }> & {
        readonly description: string
      }
    >()
  })

  it('a text form with no list prints the fields of the result', () => {
    expectTypeOf<RunOf<'page', { output: { text: { line: readonly { field: { total: object } }[] } } }>>().toEqualTypeOf<
      { output: { text: { line: readonly { field: { total: object } }[] } } } & { readonly description: string }
    >()
  })

  it('a text form with no line prints the items of a list of texts', () => {
    expectTypeOf<RunOf<'names', { output: { text: object } }>>().toEqualTypeOf<
      { output: { text: object } } & { readonly description: string }
    >()
  })

  it('a text form with no line prints the items of a named list of texts', () => {
    expectTypeOf<RunOf<'page', { output: { text: { each: { lines: object } } } }>>().toEqualTypeOf<
      { output: { text: { each: { lines: object } } } } & { readonly description: string }
    >()
  })

  it('a command that requires a terminal is accepted as it is', () => {
    expectTypeOf<RunOf<'names', { terminal: { required: object } }>>().toEqualTypeOf<
      { terminal: { required: object } } & { readonly description: string }
    >()
  })

  it('result codes of a true or false field are accepted as they are', () => {
    expectTypeOf<RunOf<'verify', { resultExits: { ok: { true: Code; false: Code } } }>>().toEqualTypeOf<
      { resultExits: { ok: { true: Code; false: Code } } } & { readonly description: string }
    >()
  })

  it('result codes of a field in an object of the result are accepted as they are', () => {
    expectTypeOf<RunOf<'verify', { resultExits: { report: { state: { blocked: Code } } } }>>().toEqualTypeOf<
      { resultExits: { report: { state: { blocked: Code } } } } & { readonly description: string }
    >()
  })

  it('result codes of a field that is an object or a list are accepted as they are', () => {
    expectTypeOf<RunOf<'audit', { resultExits: { owner: { length: { '2': Code } } } }>>().toEqualTypeOf<
      { resultExits: { owner: { length: { '2': Code } } } } & { readonly description: string }
    >()
  })

  it('result codes of a result that is true or false are accepted as they are', () => {
    expectTypeOf<RunOf<'isOpen', { resultExits: { false: Code } }>>().toEqualTypeOf<
      { resultExits: { false: Code } } & { readonly description: string }
    >()
  })

  it('an input that can read stdin is accepted for a field that takes a path or content', () => {
    expectTypeOf<
      RunOf<'merge', { input: { base: { string: FromStdin }; schema: { 'optional-string': FromStdin }; sources: { strings: FromStdin } } }>
    >().toEqualTypeOf<
      { input: { base: { string: FromStdin }; schema: { 'optional-string': FromStdin }; sources: { strings: FromStdin } } } & {
        readonly description: string
      }
    >()
  })

  it('the text of stdin is accepted for a field that takes a string', () => {
    expectTypeOf<RunOf<'note', { input: { '0': { 'stdin-text': Described } } }>>().toEqualTypeOf<
      { input: { '0': { 'stdin-text': Described } } } & { readonly description: string }
    >()
  })

  it('the JSON of stdin is accepted for a field that takes every JSON value', () => {
    expectTypeOf<RunOf<'store', { input: { '0': { string: Described }; '1': { 'stdin-json': Described } } }>>().toEqualTypeOf<
      { input: { '0': { string: Described }; '1': { 'stdin-json': Described } } } & { readonly description: string }
    >()
  })

  it('the globals are the config, by their fields', () => {
    expectTypeOf<
      ConfigFrom<{ globals: { auth: { token: { string: { description: string } } }; color: { switch: { description: string } } } }>
    >().toEqualTypeOf<{ readonly auth: { readonly token: string }; readonly color: boolean }>()
  })

  it('a close in a group of the SDK is accepted as it is', () => {
    expectTypeOf<CloseOf<{ session: { end: object } }>>().toEqualTypeOf<{ readonly session: { readonly end: object } }>()
  })
})

describe('a CLI file that does not match the SDK is refused naming the operation', () => {
  it('a close the SDK does not have', () => {
    expectTypeOf<CloseOf<{ session: { leave: object } }>>().toEqualTypeOf<{
      readonly session: { readonly leave: 'the sdk has no operation session.leave' }
    }>()
  })

  it('a close that stops at a group', () => {
    expectTypeOf<CloseOf<{ session: object }>>().toEqualTypeOf<{ readonly session: 'the sdk has a group session, not an operation' }>()
  })

  it('a close that is optional in the SDK', () => {
    expectTypeOf<Checked<{ readonly close: { maybe: object }; readonly commands: object }, OptionalSdk>['close']>().toEqualTypeOf<{
      readonly maybe: 'the sdk can be without maybe, because it is optional'
    }>()
  })

  it('a close in an optional group of the SDK', () => {
    expectTypeOf<Checked<{ readonly close: { extra: { end: object } }; readonly commands: object }, OptionalSdk>['close']>().toEqualTypeOf<{
      readonly extra: 'the sdk can be without extra, because it is optional'
    }>()
  })

  it('a command of an optional operation of the SDK', () => {
    expectTypeOf<Checked<{ readonly commands: { maybe: { go: { description: string } } } }, OptionalSdk>['commands']>().toEqualTypeOf<{
      readonly maybe: 'the sdk can be without maybe, because it is optional'
    }>()
  })

  it('a close that needs an input', () => {
    expectTypeOf<CloseOf<{ note: object }>>().toEqualTypeOf<{
      readonly note: 'the operation note needs an input, so it cannot close the sdk'
    }>()
  })

  it('a close that returns no result', () => {
    expectTypeOf<CloseOf<{ session: { stop: object } }>>().toEqualTypeOf<{
      readonly session: { readonly stop: 'the operation session.stop does not return a result' }
    }>()
  })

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

  it('an input that can read stdin for a field that takes a string', () => {
    expectTypeOf<
      RunOf<'note', { input: { '0': { string: FromStdin } } }>
    >().toEqualTypeOf<'the input does not fill what the operation note takes'>()
  })

  it('an input that cannot read stdin for a field that takes a path or content', () => {
    expectTypeOf<
      RunOf<'merge', { input: { base: { string: Described }; schema: { 'optional-string': FromStdin }; sources: { strings: FromStdin } } }>
    >().toEqualTypeOf<'the input does not fill what the operation merge takes'>()
  })

  it('the JSON of stdin for a field that takes a string', () => {
    expectTypeOf<
      RunOf<'note', { input: { '0': { 'stdin-json': Described } } }>
    >().toEqualTypeOf<'the input does not fill what the operation note takes'>()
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

  it('a text form with a field the item does not have', () => {
    expectTypeOf<
      RunOf<'page', TextOf<{ text: string } | { field: { caller: { age: object } } }>>
    >().toEqualTypeOf<'an item of the operation page has no text, number or boolean at caller.age'>()
  })

  it('a text form with a field that is an object', () => {
    expectTypeOf<
      RunOf<'page', TextOf<{ field: { caller: object } }>>
    >().toEqualTypeOf<'an item of the operation page has no text, number or boolean at caller'>()
  })

  it('a text form with no line for a list of objects', () => {
    expectTypeOf<
      RunOf<'page', { output: { text: { each: { calls: object } } } }>
    >().toEqualTypeOf<'an item of the operation page is not a text, a number or a boolean, so the text form needs a line'>()
  })

  it('a text form with no line for a result that is an object', () => {
    expectTypeOf<
      RunOf<'page', { output: { text: object } }>
    >().toEqualTypeOf<'an item of the operation page is not a text, a number or a boolean, so the text form needs a line'>()
  })

  it('a result code of a field the result does not have', () => {
    expectTypeOf<
      RunOf<'verify', { resultExits: { verdict: { blocked: Code } } }>
    >().toEqualTypeOf<'the result of the operation verify has no field verdict'>()
  })

  it('a result code of a value the field cannot hold', () => {
    expectTypeOf<
      RunOf<'verify', { resultExits: { report: { state: { blocked: Code; lost: Code } } } }>
    >().toEqualTypeOf<'the field report.state of the operation verify cannot be lost'>()
  })

  it('a result code of the length of a list', () => {
    expectTypeOf<
      RunOf<'audit', { resultExits: { findings: { length: { '1': Code } } } }>
    >().toEqualTypeOf<'the field findings of the operation audit has no field length'>()
  })

  it('a result code of the length of a text', () => {
    expectTypeOf<
      RunOf<'audit', { resultExits: { title: { length: { '1': Code } } } }>
    >().toEqualTypeOf<'the field title of the operation audit has no field length'>()
  })

  it('a result code of a place in a list', () => {
    expectTypeOf<
      RunOf<'audit', { resultExits: { range: { '0': { '1': Code } } } }>
    >().toEqualTypeOf<'the field range of the operation audit has no field 0'>()
  })

  it('a result code of the length of a result that is a list', () => {
    expectTypeOf<
      RunOf<'names', { resultExits: { length: { '1': Code } } }>
    >().toEqualTypeOf<'the result of the operation names has no field length'>()
  })

  it('a result code of a member of a number', () => {
    expectTypeOf<
      RunOf<'page', { resultExits: { total: { toFixed: { length: { '1': Code } } } } }>
    >().toEqualTypeOf<'the field total of the operation page has no field toFixed'>()
  })

  it('a text form with the length of a list', () => {
    expectTypeOf<
      RunOf<'audit', { output: { text: { line: readonly { field: { findings: { length: object } } }[] } } }>
    >().toEqualTypeOf<'an item of the operation audit has no text, number or boolean at findings.length'>()
  })

  it('a text form with the length of a text', () => {
    expectTypeOf<
      RunOf<'audit', { output: { text: { line: readonly { field: { title: { length: object } } }[] } } }>
    >().toEqualTypeOf<'an item of the operation audit has no text, number or boolean at title.length'>()
  })

  it('a text form with a field of an item that can also be a list', () => {
    expectTypeOf<
      RunOf<'audit', { output: { text: { each: { rows: object }; line: readonly { field: { length: object } }[] } } }>
    >().toEqualTypeOf<'an item of the operation audit has no text, number or boolean at length'>()
  })

  it('a text form whose each is a place in a list', () => {
    expectTypeOf<
      RunOf<'audit', { output: { text: { each: { pages: { '0': object } } } } }>
    >().toEqualTypeOf<'the operation audit does not return a list at pages.0'>()
  })

  it('a terminal with another key than required is refused naming the operation', () => {
    expectTypeOf<
      RunOf<'names', { terminal: { required: object; wanted: object } }>
    >().toEqualTypeOf<'the terminal of the operation names takes the one key required'>()
  })

  it('a terminal with a misspelled key is refused naming the operation', () => {
    expectTypeOf<
      RunOf<'follow', { output: { 'json-stream': object }; terminal: { requird: object } }>
    >().toEqualTypeOf<'the terminal of the operation follow takes the one key required'>()
  })

  it('a terminal that is a text is refused naming the operation', () => {
    expectTypeOf<RunOf<'names', { terminal: string }>>().toEqualTypeOf<'the terminal of the operation names takes the one key required'>()
  })

  it('the child-ending form over an operation that returns something else is refused naming the operation', () => {
    expectTypeOf<
      RunOf<'names', { output: { 'child-ending': object } }>
    >().toEqualTypeOf<'the operation names does not return how a child ended'>()
  })

  it('a result code of a stream', () => {
    expectTypeOf<
      RunOf<'follow', { output: { 'json-stream': object }; resultExits: { '1': Code } }>
    >().toEqualTypeOf<'the operation follow returns a stream, which has no code for its result'>()
  })

  it('a text form whose each is not a list', () => {
    expectTypeOf<
      RunOf<'page', { output: { text: { each: { total: object }; line: readonly { text: string }[] } } }>
    >().toEqualTypeOf<'the operation page does not return a list at total'>()
  })

  it('a text form from an operation that returns a stream', () => {
    expectTypeOf<
      RunOf<'follow', { output: { text: { line: readonly { text: string }[] } } }>
    >().toEqualTypeOf<'the operation follow does not return a result'>()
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
