import type { SwitchGiven } from './flag-word'
import { type Found, lastOf } from './found'

const ON: readonly string[] = ['1', 'true']

const OFF: readonly string[] = ['0', 'false']

export const SWITCH_WORDS: readonly string[] = [...ON, ...OFF]

export const switchedBy = (flag: string, switches: readonly SwitchGiven[]): Found<boolean> =>
  lastOf(switches.filter(given => given.flag === flag).map(({ isOn }) => isOn))

export const switchOf = (text: string): Found<boolean> =>
  SWITCH_WORDS.includes(text) ? { kind: 'found', value: ON.includes(text) } : { kind: 'not-found' }
