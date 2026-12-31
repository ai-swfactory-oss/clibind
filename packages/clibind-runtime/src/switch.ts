import { type Found, lastOf } from './found'
import { type Switch, switchFlagsOf } from './switch-flags'

const ON: readonly string[] = ['1', 'true']

const OFF: readonly string[] = ['0', 'false']

export const SWITCH_WORDS: readonly string[] = [...ON, ...OFF]

export const switchedBy = (input: Switch, words: readonly string[]): Found<boolean> => {
  const flags = switchFlagsOf(input)
  return lastOf(words.filter(word => flags.includes(word)).map(word => word === input.flag))
}

export const switchOf = (text: string): Found<boolean> =>
  SWITCH_WORDS.includes(text) ? { kind: 'found', value: ON.includes(text) } : { kind: 'not-found' }
