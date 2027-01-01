import { firstOf } from './found'
import { type Flagged, flagsOf, type Switch } from './switch-flags'

interface OptionFlags extends Flagged {
  readonly kind: 'option' | 'repeated-option'
}

interface SwitchFlags extends Switch {
  readonly kind: 'switch'
}

interface Flagless {
  readonly kind: 'positional' | 'repeated-positional' | 'environment' | 'stdin'
}

export interface SwitchGiven {
  readonly kind: 'switch-given'
  readonly flag: string
  readonly isOn: boolean
}

export interface OptionGiven {
  readonly kind: 'option-given'
  readonly flag: string
  readonly text: string
}

interface OptionOpen {
  readonly kind: 'value-next'
  readonly flag: string
}

interface SwitchValued {
  readonly kind: 'valued-switch'
  readonly flag: string
}

export type FlagWord = OptionOpen | OptionGiven | SwitchGiven | SwitchValued | { readonly kind: 'no-flag' }

const EQUALS = '='

const textsAfter = (flags: readonly string[], word: string): readonly string[] =>
  flags.map(flag => `${flag}${EQUALS}`).flatMap(start => (word.startsWith(start) ? [word.slice(start.length)] : []))

const optionWord = (option: OptionFlags, word: string): readonly FlagWord[] => {
  const { flag } = option
  const flags = flagsOf(option)
  if (flags.includes(word)) return [{ kind: 'value-next', flag }]
  return textsAfter(flags, word).map(text => ({ kind: 'option-given', flag, text }))
}

const switchWord = (input: SwitchFlags, word: string): readonly FlagWord[] => {
  const { flag, negation } = input
  const on = flagsOf(input)
  const off = negation.kind === 'flag' ? [negation.flag] : []
  if (on.includes(word)) return [{ kind: 'switch-given', flag, isOn: true }]
  if (off.includes(word)) return [{ kind: 'switch-given', flag, isOn: false }]
  return textsAfter([...on, ...off], word).map(() => ({ kind: 'valued-switch', flag }))
}

const wordOf = (input: OptionFlags | SwitchFlags | Flagless, word: string): readonly FlagWord[] => {
  switch (input.kind) {
    case 'option':
    case 'repeated-option':
      return optionWord(input, word)
    case 'switch':
      return switchWord(input, word)
    case 'positional':
    case 'repeated-positional':
    case 'environment':
    case 'stdin':
      return []
  }
}

export const flagWordOf = (inputs: readonly (OptionFlags | SwitchFlags | Flagless)[], word: string): FlagWord => {
  const read = firstOf(inputs.flatMap(input => wordOf(input, word)))
  return read.kind === 'found' ? read.value : { kind: 'no-flag' }
}
