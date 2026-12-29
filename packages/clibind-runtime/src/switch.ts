import { type Found, lastOf } from './found'

export type Negation = { readonly kind: 'none' } | { readonly kind: 'flag'; readonly flag: string }

export interface Switch {
  readonly flag: string
  readonly default: boolean
  readonly negation: Negation
}

const ON: readonly string[] = ['1', 'true']

const OFF: readonly string[] = ['0', 'false']

export const SWITCH_WORDS: readonly string[] = [...ON, ...OFF]

export const switchFlagsOf = ({ flag, negation }: Switch): readonly string[] => (negation.kind === 'flag' ? [flag, negation.flag] : [flag])

export const switchedBy = (input: Switch, words: readonly string[]): Found<boolean> => {
  const flags = switchFlagsOf(input)
  return lastOf(words.filter(word => flags.includes(word)).map(word => word === input.flag))
}

export const switchOf = (text: string): Found<boolean> =>
  SWITCH_WORDS.includes(text) ? { kind: 'found', value: ON.includes(text) } : { kind: 'not-found' }
