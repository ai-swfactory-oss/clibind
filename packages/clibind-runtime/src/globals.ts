import { err, ok, type Result } from '@ai-swfactory-oss/fp'

import { END_OF_OPTIONS, type ScalarOf, scalarOf, type ScalarType } from './scalar'

export type Env = Readonly<Record<string, string | undefined>>

export interface GlobalInput {
  readonly flag: string
  readonly env: string
  readonly type: ScalarType
}

export type GlobalInputs = Readonly<Record<string, GlobalInput>>

export type ConfigOf<G extends GlobalInputs> = { readonly [K in keyof G]: ScalarOf<G[K]['type']> }

interface GlobalsRead<G extends GlobalInputs> {
  readonly config: ConfigOf<G>
  readonly rest: readonly string[]
}

interface SplitWords {
  readonly given: ReadonlyMap<string, string>
  readonly rest: readonly string[]
}

const isConfig = <G extends GlobalInputs>(globals: G, values: Readonly<Record<string, unknown>>): values is ConfigOf<G> =>
  Object.entries(globals).every(([name, global]) => typeof values[name] === global.type)

const splitWords = (flags: ReadonlySet<string>, argv: readonly string[]): Result<SplitWords, string> => {
  const given = new Map<string, string>()
  const rest: string[] = []
  let pending: string | undefined
  let open = true
  for (const word of argv) {
    if (pending !== undefined) {
      given.set(pending, word)
      pending = undefined
    } else if (open && flags.has(word)) pending = word
    else {
      if (word === END_OF_OPTIONS) open = false
      rest.push(word)
    }
  }
  return pending === undefined ? ok({ given, rest }) : err(`the global option ${pending} needs a value`)
}

export const readGlobals = <G extends GlobalInputs>(globals: G, argv: readonly string[], env: Env): Result<GlobalsRead<G>, string> => {
  const split = splitWords(new Set(Object.values(globals).map(global => global.flag)), argv)
  if (!split.ok) return split
  const values: Record<string, unknown> = {}
  for (const [name, { flag, env: variable, type }] of Object.entries(globals)) {
    const text = split.value.given.get(flag) ?? env[variable]
    if (text === undefined) return err(`the global option ${flag} is missing: pass ${flag} or set ${variable}`)
    const value = scalarOf(type, text)
    if (value === undefined) return err(`the global option ${flag} takes a ${type}, not '${text}'`)
    values[name] = value
  }
  return isConfig(globals, values) ? ok({ config: values, rest: split.value.rest }) : err('the global options could not be read')
}
