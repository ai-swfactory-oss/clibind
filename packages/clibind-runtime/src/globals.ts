import { err, ok, type Result } from '@ai-swfactory-oss/fp'

import { type Found, lastOf } from './found'
import { END_OF_OPTIONS } from './scalar'
import { type InputError, isTypedValue, type TypedInput, type TypedValue, type TypedValueOf, typedValueOf } from './typed-value'
import type { GlobalUsageError } from './usage'

export type Env = Readonly<Record<string, string | undefined>>

export type GlobalOptionInput = TypedInput & { readonly kind: 'option'; readonly flag: string; readonly env: string }

export type EnvironmentInput = TypedInput & { readonly kind: 'environment'; readonly env: string }

export type GlobalInput = GlobalOptionInput | EnvironmentInput

export type GlobalInputs = Readonly<Record<string, GlobalInput>>

export type ConfigOf<G extends GlobalInputs> = { readonly [K in keyof G]: TypedValueOf<G[K]> }

interface GlobalsRead<G extends GlobalInputs> {
  readonly config: Result<ConfigOf<G>, GlobalUsageError>
  readonly rest: readonly string[]
}

interface GivenGlobal {
  readonly flag: string
  readonly text: string
}

type Pending = { readonly kind: 'none' } | { readonly kind: 'global'; readonly flag: string }

interface SplitWords {
  readonly given: readonly GivenGlobal[]
  readonly rest: readonly string[]
  readonly pending: Pending
}

const isConfig = <G extends GlobalInputs>(globals: G, values: Readonly<Record<string, TypedValue>>): values is ConfigOf<G> =>
  Object.entries(globals).every(([name, global]) =>
    Object.entries(values).some(([read, value]) => read === name && isTypedValue(global, value)),
  )

const optionError = ({ flag, env }: GlobalOptionInput, error: InputError): GlobalUsageError => {
  switch (error.kind) {
    case 'missing':
      return { kind: 'missing-global-option', flag, env }
    case 'mistyped':
      return { kind: 'mistyped-global-option', flag, type: error.type, text: error.text }
    case 'unlisted':
      return { kind: 'unlisted-global-option', flag, values: error.values, text: error.text }
  }
}

const environmentError = ({ env }: EnvironmentInput, error: InputError): GlobalUsageError => {
  switch (error.kind) {
    case 'missing':
      return { kind: 'missing-variable', env }
    case 'mistyped':
      return { kind: 'mistyped-variable', env, type: error.type }
    case 'unlisted':
      return { kind: 'unlisted-variable', env, values: error.values }
  }
}

const globalError = (global: GlobalInput, error: InputError): GlobalUsageError =>
  global.kind === 'option' ? optionError(global, error) : environmentError(global, error)

const splitWords = (flags: ReadonlySet<string>, argv: readonly string[]): SplitWords => {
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
  return { given, rest, pending }
}

const flagsOf = (global: GlobalInput): readonly string[] => (global.kind === 'option' ? [global.flag] : [])

const textOf = (global: GlobalInput, given: readonly GivenGlobal[], env: Env): Found<string> => {
  const flags = flagsOf(global)
  const fromEnv = Object.entries(env).flatMap(([name, value]) => (name === global.env && typeof value === 'string' ? [value] : []))
  const fromFlag = given.filter(({ flag }) => flags.includes(flag)).map(({ text }) => text)
  return lastOf([...fromEnv, ...fromFlag])
}

const readConfig = <G extends GlobalInputs>(
  globals: G,
  { given, pending }: SplitWords,
  env: Env,
): Result<ConfigOf<G>, GlobalUsageError> => {
  if (pending.kind === 'global') return err({ kind: 'global-option-without-value', flag: pending.flag })
  const values: Record<string, TypedValue> = {}
  for (const [name, global] of Object.entries(globals)) {
    const value = typedValueOf(global, textOf(global, given, env))
    if (!value.ok) return err(globalError(global, value.error))
    values[name] = value.value
  }
  return isConfig(globals, values) ? ok(values) : err({ kind: 'unreadable-global-options' })
}

export const readGlobals = <G extends GlobalInputs>(globals: G, argv: readonly string[], env: Env): GlobalsRead<G> => {
  const split = splitWords(new Set(Object.values(globals).flatMap(flagsOf)), argv)
  return { config: readConfig(globals, split, env), rest: split.rest }
}
