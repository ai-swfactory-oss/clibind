const JOINED = /^-[^-\d]./

export const flagNameOf = (word: string): string => word.split('=').slice(0, 1).join('')

export const shownWord = (word: string): string => {
  if (!word.startsWith('-')) return word
  const name = flagNameOf(word)
  return JOINED.test(name) ? `${name.slice(0, 2)}…` : name
}
