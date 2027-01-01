import type { Result } from '@ai-swfactory-oss/fp'
import type { AttachedEnding } from '@ai-swfactory-oss/process'

import type { CommandFailure } from './ending'
import type { JsonValue } from './json'
import type { GivenOrAbsent } from './presence'
import type { PathOrContent } from './stdin-input'

interface Described {
  readonly description: string
}

interface FromStdin extends Described {
  readonly stdin: object
}

export type Keys<T> = T extends unknown ? Extract<keyof T, string> : never

type Memberless = string | number | boolean | Iterable<unknown> | ((...args: never) => unknown)

type Fielded<T> = T extends Memberless ? object : T

type Under<T, K> = T extends unknown ? (K extends keyof T ? NonNullable<T[K]> : never) : never

type Kind<T> = T extends { readonly 'optional-string': FromStdin }
  ? GivenOrAbsent<PathOrContent>
  : T extends { readonly string: FromStdin }
    ? PathOrContent
    : T extends { readonly strings: FromStdin }
      ? readonly PathOrContent[]
      : T extends { readonly 'stdin-text': Described }
        ? string
        : T extends { readonly 'stdin-json': Described }
          ? JsonValue
          : ValueKind<T>

type ValueKind<T> = T extends { readonly 'optional-string': Described }
  ? GivenOrAbsent<string>
  : T extends { readonly 'optional-number': Described }
    ? GivenOrAbsent<number>
    : T extends { readonly 'optional-choice': { readonly values: infer W } }
      ? GivenOrAbsent<Keys<W>>
      : T extends { readonly constant: { readonly value: infer C } }
        ? C
        : T extends { readonly 'constant-word': infer W }
          ? Keys<W>
          : T extends { readonly string: Described }
            ? string
            : T extends { readonly number: Described }
              ? number
              : T extends { readonly choice: Described & { readonly values: infer W } }
                ? Keys<W>
                : T extends { readonly switch: Described }
                  ? boolean
                  : T extends { readonly strings: Described }
                    ? readonly string[]
                    : T extends { readonly numbers: Described }
                      ? readonly number[]
                      : T extends { readonly choices: Described & { readonly values: infer W } }
                        ? readonly Keys<W>[]
                        : NoKind

interface NoKind {
  readonly kind: 'no-kind'
}

type ValueOf<T> = [Kind<T>] extends [NoKind] ? { readonly [K in keyof T]: ValueOf<T[K]> } : Kind<T>

export type ConfigFrom<D> = D extends { readonly globals: infer G } ? ValueOf<G> : object

export type InputOf<C> = C extends { readonly input: infer I } ? I : object

export type ArgumentsOf<I> = [keyof I] extends [never]
  ? []
  : I extends { readonly '0': infer A }
    ? I extends { readonly '1': infer B }
      ? I extends { readonly '2': infer E }
        ? [ValueOf<A>, ValueOf<B>, ValueOf<E>]
        : [ValueOf<A>, ValueOf<B>]
      : [ValueOf<A>]
    : [ValueOf<I>]

type UnknownField<T, R, P extends string = ''> = [Kind<T>] extends [NoKind]
  ? { [K in Keys<T>]: K extends Keys<R> ? UnknownField<T[K & keyof T], Under<R, K>, `${P}${K}.`> : `${P}${K}` }[Keys<T>]
  : never

type UnknownIn<I, A> = I extends { readonly '0': unknown }
  ? UnknownField<I, A>
  : A extends readonly [(infer R)?, ...unknown[]]
    ? UnknownField<I, NonNullable<R>>
    : never

type FormOf<C> = C extends { readonly output: infer O } ? Keys<O> : 'json'

export type ExitsOf<C> = C extends { readonly exits: infer E } ? Keys<E> : never

type CheckedExits<C, F extends CommandFailure, L extends string> = [Exclude<ExitsOf<C>, F['kind']>] extends [never]
  ? C
  : `${L} cannot fail with ${Exclude<ExitsOf<C>, F['kind']>}`

type Refusal<Form, T, L extends string> = Form extends 'line-stream'
  ? [T] extends [string]
    ? never
    : `an item of ${L} is not a string`
  : Form extends 'lines'
    ? [T] extends [readonly string[]]
      ? never
      : `${L} does not return a list of strings`
    : Form extends 'child-ending'
      ? [T] extends [AttachedEnding]
        ? never
        : `${L} does not return how a child ended`
      : never

type LiveKeys<P> = { [K in Keys<P>]-?: [P[K & keyof P]] extends [undefined] ? never : K }[Keys<P>]

type PathText<P> = { [K in LiveKeys<P>]: [LiveKeys<Under<P, K>>] extends [never] ? K : `${K}.${PathText<Under<P, K>>}` }[LiveKeys<P>]

interface NoValue {
  readonly kind: 'no-value'
}

type At<T, P> = [LiveKeys<P>] extends [never]
  ? T
  : [LiveKeys<P>] extends [keyof Fielded<T>]
    ? At<Fielded<T>[LiveKeys<P> & keyof Fielded<T>], Under<P, LiveKeys<P>>>
    : NoValue

type PartRefusal<I, R, L extends string> = R extends { readonly field: infer P extends object }
  ? [At<I, P>] extends [string | number | boolean]
    ? never
    : `an item of ${L} has no text, number or boolean at ${PathText<P>}`
  : never

interface NoLine {
  readonly kind: 'no-line'
}

type PartOf<X> = X extends { readonly line: readonly (infer N)[] } ? N : NoLine

type LineRefusal<I, N, L extends string> = [N] extends [NoLine]
  ? [I] extends [string | number | boolean]
    ? never
    : `an item of ${L} is not a text, a number or a boolean, so the text form needs a line`
  : PartRefusal<I, N, L>

type LinesRefusal<T, E, N, L extends string> = [LiveKeys<E>] extends [never]
  ? LineRefusal<T extends readonly (infer I)[] ? I : T, N, L>
  : At<T, E> extends readonly (infer I)[]
    ? LineRefusal<I, N, L>
    : `${L} does not return a list at ${PathText<E>}`

type TextRefusal<C, T, L extends string> = C extends {
  readonly output: { readonly text: infer X extends object }
}
  ? LinesRefusal<T, X extends { readonly each: infer E } ? E : object, PartOf<X>, L>
  : never

type WordOf<T> = T extends string | number | boolean ? `${T}` : never

type FieldOf<P extends string, L extends string> = P extends '' ? `the result of ${L}` : `the field ${P} of ${L}`

type ResultCodeRefusal<E, T, L extends string, P extends string = ''> = {
  [K in Keys<E>]: E[K & keyof E] extends { readonly code: number }
    ? K extends WordOf<T>
      ? never
      : `${FieldOf<P, L>} cannot be ${K}`
    : K extends Keys<Fielded<T>>
      ? ResultCodeRefusal<E[K & keyof E], Under<Fielded<T>, K>, L, P extends '' ? K : `${P}.${K}`>
      : `${FieldOf<P, L>} has no field ${K}`
}[Keys<E>]

type ResultExitRefusal<C, T, L extends string> = C extends { readonly resultExits: infer E } ? ResultCodeRefusal<E, T, L> : never

type ResultRefusal<C, T, L extends string> = Refusal<FormOf<C>, T, L> | TextRefusal<C, T, L> | ResultExitRefusal<C, T, L>

type CheckedResult<C, T, F extends CommandFailure, L extends string> = [ResultRefusal<C, T, L>] extends [never]
  ? CheckedExits<C, F, L>
  : ResultRefusal<C, T, L>

type CheckedReturn<C, R, L extends string> =
  FormOf<C> extends 'json-stream' | 'line-stream'
    ? C extends { readonly resultExits: object }
      ? `${L} returns a stream, which has no code for its result`
      : R extends AsyncIterable<Result<infer T, infer F extends CommandFailure>>
        ? CheckedResult<C, T, F, L>
        : `${L} does not return a stream of results`
    : Awaited<R> extends Result<infer T, infer F extends CommandFailure>
      ? CheckedResult<C, T, F, L>
      : `${L} does not return a result`

type TerminalRefusal<C, L extends string> = C extends { readonly terminal: infer X }
  ? X extends { readonly required: object }
    ? [Exclude<Keys<X>, 'required'>] extends [never]
      ? never
      : `the terminal of ${L} takes the one key required`
    : `the terminal of ${L} takes the one key required`
  : never

type CheckedCommand<C, A, R, L extends string> = [TerminalRefusal<C, L>] extends [never] ? CheckedCall<C, A, R, L> : TerminalRefusal<C, L>

type CheckedCall<C, A, R, L extends string> = [UnknownIn<InputOf<C>, A>] extends [never]
  ? ArgumentsOf<InputOf<C>> extends A
    ? CheckedReturn<C, R, L>
    : `the input does not fill what ${L} takes`
  : `${L} has no field ${UnknownIn<InputOf<C>, A>}`

type Optional<X> = unknown extends X ? false : undefined extends X ? true : false

type CheckedTree<T, Sdk, P extends string = ''> = {
  readonly [K in keyof T]: K extends keyof Sdk & string
    ? Sdk[K] extends (...args: infer A) => infer R
      ? { readonly [W in keyof T[K]]: CheckedCommand<T[K][W], A, R, `the operation ${P}${K}`> }
      : Optional<Sdk[K]> extends true
        ? `the sdk can be without ${P}${K}, because it is optional`
        : CheckedTree<T[K], Sdk[K], `${P}${K}.`>
    : `the sdk has no operation ${P}${K & string}`
}

type CheckedClosing<A, R, T, L extends string> = [] extends A
  ? Awaited<R> extends Result<unknown, infer _F extends CommandFailure>
    ? [Keys<T>] extends [never]
      ? T
      : `${L} holds no operation ${Keys<T>}`
    : `${L} does not return a result`
  : `${L} needs an input, so it cannot close the sdk`

type CheckedClose<T, Sdk, P extends string = ''> = {
  readonly [K in keyof T]: K extends keyof Sdk & string
    ? Sdk[K] extends (...args: infer A) => infer R
      ? CheckedClosing<A, R, T[K], `the operation ${P}${K}`>
      : Optional<Sdk[K]> extends true
        ? `the sdk can be without ${P}${K}, because it is optional`
        : [Keys<T[K]>] extends [never]
          ? `the sdk has a group ${P}${K}, not an operation`
          : CheckedClose<T[K], Sdk[K], `${P}${K}.`>
    : `the sdk has no operation ${P}${K & string}`
}

type ClosePart<D, Sdk> = D extends { readonly close: infer P } ? { readonly close: CheckedClose<P, Sdk> } : object

export type Checked<D, Sdk> = unknown extends Sdk
  ? D
  : D extends { readonly commands: infer T }
    ? { readonly commands: CheckedTree<T, Sdk> } & ClosePart<D, Sdk>
    : D
