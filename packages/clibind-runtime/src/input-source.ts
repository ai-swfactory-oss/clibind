import { firstOf, type Found } from './found'

export type Env = Readonly<Record<string, string | undefined>>

interface FlagText {
  readonly kind: 'flag-text'
  readonly text: string
}

interface VariableText {
  readonly kind: 'variable-text'
  readonly name: string
  readonly text: string
}

export type InputSource = FlagText | VariableText | { readonly kind: 'no-text' }

const isBlank = (text: string): boolean => text.trim() === ''

const setVariables = (names: readonly string[], env: Env): readonly VariableText[] =>
  names.flatMap(name =>
    Object.entries(env).flatMap(([variable, text]): readonly VariableText[] =>
      variable === name && text !== undefined && !isBlank(text) ? [{ kind: 'variable-text', name, text }] : [],
    ),
  )

export const sourceOf = (names: readonly string[], texts: readonly string[], env: Env): InputSource => {
  const flagged = texts.filter(text => names.length === 0 || !isBlank(text)).map((text): FlagText => ({ kind: 'flag-text', text }))
  const source = firstOf<InputSource>([...flagged, ...setVariables(names, env)])
  return source.kind === 'found' ? source.value : { kind: 'no-text' }
}

export const textIn = (source: InputSource): Found<string> =>
  source.kind === 'no-text' ? { kind: 'not-found' } : { kind: 'found', value: source.text }
