import { err, mapErr, ok, type Result } from '@ai-swfactory-oss/fp'

import { flagWordOf, type OptionGiven, type SwitchGiven } from './flag-word'
import { firstOf } from './found'
import { type Env, type InputSource, sourceOf, textIn } from './input-source'
import { isTypedValue } from './is-typed-value'
import { SWITCH_WORDS, switchedBy, switchOf } from './switch'
import type { Flagged, Switch } from './switch-flags'
import { type InputError, type TypedInput, type TypedValue, type TypedValueOf, typedValueOf } from './typed-value'
import type { GlobalUsageError, VariableUsageError } from './usage'

export type GlobalOptionInput = TypedInput & Flagged & { readonly kind: 'option'; readonly env: readonly string[] }

export interface GlobalSwitchInput extends Switch {
  readonly kind: 'switch'
  readonly env: readonly string[]
}

export type EnvironmentInput = TypedInput & { readonly kind: 'environment'; readonly env: readonly string[] }

export type GlobalInput = GlobalOptionInput | GlobalSwitchInput | EnvironmentInput

export type GlobalInputs = Readonly<Record<string, GlobalInput>>

type GlobalValueOf<G extends GlobalInput> = G extends TypedInput ? TypedValueOf<G> : boolean

export type ConfigOf<G extends GlobalInputs> = { readonly [K in keyof G]: GlobalValueOf<G[K]> }

type GlobalValue = TypedValue | boolean

interface GlobalsRead<G extends GlobalInputs> {
  readonly config: Result<ConfigOf<G>, GlobalUsageError>
  readonly rest: readonly string[]
}

type Pending = { readonly kind: 'none' } | { readonly kind: 'global'; readonly flag: string }

interface SplitWords {
  readonly given: readonly OptionGiven[]
  readonly switches: readonly SwitchGiven[]
  readonly valued: readonly string[]
  readonly rest: readonly string[]
  readonly pending: Pending
}

const isValueOf = (global: GlobalInput, value: GlobalValue): boolean =>
  global.kind === 'switch' ? typeof value === 'boolean' : isTypedValue(global, value)

const isConfig = <G extends GlobalInputs>(globals: G, values: Readonly<Record<string, GlobalValue>>): values is ConfigOf<G> =>
  Object.entries(globals).every(([name, global]) =>
    Object.entries(values).some(([read, value]) => read === name && isValueOf(global, value)),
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

const variableError = (env: string, error: Exclude<InputError, { readonly kind: 'missing' }>): VariableUsageError =>
  error.kind === 'mistyped'
    ? { kind: 'mistyped-variable', env, type: error.type }
    : { kind: 'unlisted-variable', env, values: error.values }

const globalError =
  (global: GlobalOptionInput | EnvironmentInput, source: InputSource) =>
  (error: InputError): GlobalUsageError => {
    if (source.kind === 'variable-text' && error.kind !== 'missing') return variableError(source.name, error)
    return global.kind === 'option' ? optionError(global, error) : { kind: 'missing-variable', env: global.env }
  }

const splitWords = (globals: GlobalInputs, argv: readonly string[]): SplitWords => {
  const declared = Object.values(globals)
  const given: OptionGiven[] = []
  const switches: SwitchGiven[] = []
  const valued: string[] = []
  const rest: string[] = []
  let pending: Pending = { kind: 'none' }
  let open = true
  for (const word of argv) {
    const read = flagWordOf(declared, word)
    if (pending.kind === 'global') {
      given.push({ kind: 'option-given', flag: pending.flag, text: word })
      pending = { kind: 'none' }
    } else if (!open || read.kind === 'no-flag') {
      open = false
      rest.push(word)
    } else if (read.kind === 'value-next') pending = { kind: 'global', flag: read.flag }
    else if (read.kind === 'option-given') given.push(read)
    else if (read.kind === 'switch-given') switches.push(read)
    else valued.push(read.flag)
  }
  return { given, switches, valued, rest, pending }
}

const readTyped = (
  global: GlobalOptionInput | EnvironmentInput,
  given: readonly OptionGiven[],
  env: Env,
  flags: readonly string[],
): Result<TypedValue, GlobalUsageError> => {
  const texts = global.kind === 'option' ? given.filter(({ flag }) => flag === global.flag).map(({ text }) => text) : []
  const source = sourceOf(global.env, texts, env)
  return mapErr(globalError(global, source))(typedValueOf(global, textIn(source), flags))
}

const readSwitch = (global: GlobalSwitchInput, switches: readonly SwitchGiven[], env: Env): Result<boolean, GlobalUsageError> => {
  const switched = switchedBy(global.flag, switches)
  if (switched.kind === 'found') return ok(switched.value)
  const source = sourceOf(global.env, [], env)
  if (source.kind !== 'variable-text') return ok(global.default)
  const value = switchOf(source.text)
  return value.kind === 'found' ? ok(value.value) : err({ kind: 'unlisted-variable', env: source.name, values: SWITCH_WORDS })
}

const readGlobal = (
  global: GlobalInput,
  { given, switches }: SplitWords,
  env: Env,
  flags: readonly string[],
): Result<GlobalValue, GlobalUsageError> =>
  global.kind === 'switch' ? readSwitch(global, switches, env) : readTyped(global, given, env, flags)

const readConfig = <G extends GlobalInputs>(
  globals: G,
  split: SplitWords,
  env: Env,
  flags: readonly string[],
): Result<ConfigOf<G>, GlobalUsageError> => {
  if (split.pending.kind === 'global') return err({ kind: 'global-option-without-value', flag: split.pending.flag })
  const valued = firstOf(split.valued)
  if (valued.kind === 'found') return err({ kind: 'global-switch-with-value', flag: valued.value })
  const repeated = firstOf(split.given.filter(({ flag }, index) => split.given.slice(0, index).some(earlier => earlier.flag === flag)))
  if (repeated.kind === 'found') return err({ kind: 'global-option-given-twice', flag: repeated.value.flag })
  const values: Record<string, GlobalValue> = {}
  for (const [name, global] of Object.entries(globals)) {
    const value = readGlobal(global, split, env, flags)
    if (!value.ok) return value
    values[name] = value.value
  }
  return isConfig(globals, values) ? ok(values) : err({ kind: 'unreadable-global-options' })
}

export const isGlobalFlag = (globals: GlobalInputs, word: string): boolean => flagWordOf(Object.values(globals), word).kind !== 'no-flag'

export const readGlobals = <G extends GlobalInputs>(
  globals: G,
  argv: readonly string[],
  env: Env,
  flags: readonly string[],
): GlobalsRead<G> => {
  const split = splitWords(globals, argv)
  return { config: readConfig(globals, split, env, flags), rest: split.rest }
}
