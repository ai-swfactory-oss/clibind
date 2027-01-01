import { absent, given, type GivenOrAbsent } from './presence'

const SHORT = /^-[A-Za-z]/

const LONG = /^--[A-Za-z][-A-Za-z0-9]*$/

const ONLY_DASHES = ['-', '--']

export const flagNameOf = (word: string): string => word.split('=').slice(0, 1).join('')

export const shownWord = (declared: readonly string[], word: string): GivenOrAbsent<string> => {
  const name = flagNameOf(word)
  if (!word.startsWith('-')) return given(word)
  if (ONLY_DASHES.includes(word) || declared.includes(name) || LONG.test(name)) return given(name)
  if (!SHORT.test(name)) return absent()
  return given(name.length === 2 ? name : `${name.slice(0, 2)}…`)
}
