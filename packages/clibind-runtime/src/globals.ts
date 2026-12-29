import { err, ok, type Result } from '@ai-swfactory-oss/fp'

import { type Found, lastOf } from './found'
import { END_OF_OPTIONS } from './scalar'
import { type InputError, isTypedValue, type TypedInput, type TypedValue, type TypedValueOf, typedValueOf } from './typed-value'
import type { GlobalUsageError } from './usage'

export type Env = Readonly<Record<string, string | undefined>>

export type GlobalInput = TypedInput & { readonly flag: string; readonly env: string }

export type GlobalInputs = Readonly<Record<string, GlobalInput>>

export type ConfigOf<G extends GlobalInputs> = { readonly [K in keyof G]: TypedValueOf<G[K]> }

interface GlobalsRead<G extends GlobalInputs> {
  readonly config: ConfigOf<G>
  readonly rest: readonly string[]
}

interface GivenGlobal {
  readonly flag: string
  readonly text: string
}

interface SplitWords {
  readonly given: readonly GivenGlobal[]
  readonly rest: readonly string[]
}

type Pending = { readonly kind: 'none' } | { readonly kind: 'global'; readonly flag: string }

const isConfig = <G extends GlobalInputs>(globals: G, values: Readonly<Record<string, TypedValue>>): values is ConfigOf<G> =>
  Object.entries(globals).every(([name, global]) =>
    Object.entries(values).some(([read, value]) => read === name && isTypedValue(global, value)),
  )

const globalError = ({ flag, env }: GlobalInput, error: InputError): GlobalUsageError => {
  switch (error.kind) {
    case 'missing':
      return { kind: 'missing-global-option', flag, env }
    case 'mistyped':
      return { kind: 'mistyped-global-option', flag, type: error.type, text: error.text }
    case 'unlisted':
      return { kind: 'unlisted-global-option', flag, values: error.values, text: error.text }
  }
}

const splitWords = (flags: ReadonlySet<string>, argv: readonly string[]): Result<SplitWords, GlobalUsageError> => {
  const given: GivenGlobal[] = []
  const rest: string[] = []
  let pending: Pending = { kind: 'none' }
  let open = true
  for (const word of argv) {
    if (pending.kind === 'global') {
      given.push({ flag: pending.flag, text: word })
      pending = { kind: 'none' }
    } else if (open && flags.has(word)) pending = { kind: 'global', flag: word }
    else {
      if (word === END_OF_OPTIONS) open = false
      rest.push(word)
    }
  }
  return pending.kind === 'none' ? ok({ given, rest }) : err({ kind: 'global-option-without-value', flag: pending.flag })
}

const textOf = (global: GlobalInput, given: readonly GivenGlobal[], env: Env): Found<string> => {
  const fromEnv = Object.entries(env).flatMap(([name, value]) => (name === global.env && typeof value === 'string' ? [value] : []))
  const fromFlag = given.filter(({ flag }) => flag === global.flag).map(({ text }) => text)
  return lastOf([...fromEnv, ...fromFlag])
}

export const readGlobals = <G extends GlobalInputs>(
  globals: G,
  argv: readonly string[],
  env: Env,
): Result<GlobalsRead<G>, GlobalUsageError> => {
  const split = splitWords(new Set(Object.values(globals).map(global => global.flag)), argv)
  if (!split.ok) return split
  const values: Record<string, TypedValue> = {}
  for (const [name, global] of Object.entries(globals)) {
    const value = typedValueOf(global, textOf(global, split.value.given, env))
    if (!value.ok) return err(globalError(global, value.error))
    values[name] = value.value
  }
  return isConfig(globals, values) ? ok({ config: values, rest: split.value.rest }) : err({ kind: 'unreadable-global-options' })
}
