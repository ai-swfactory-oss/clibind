import type { Printing } from './ending'
import type { OpenCliCommand } from './opencli'
import { isOwnFlag, readArgv } from './read-argv'

export interface JsonSwitch {
  readonly flag: string
  readonly description: string
}

interface JsonSwitchRead {
  readonly printing: Printing
  readonly words: readonly string[]
}

export const readJsonSwitch = (root: OpenCliCommand, flag: string, argv: readonly string[]): JsonSwitchRead => {
  const isSwitch = (word: string, index: number): boolean => {
    if (word !== flag) return false
    const before = readArgv(root, argv.slice(0, index))
    return !isOwnFlag(before, flag) && readArgv(root, argv.slice(0, index + 1)).others.length > before.others.length
  }
  const words = argv.filter((word, index) => !isSwitch(word, index))
  return { printing: words.length < argv.length ? 'json' : 'declared', words }
}
