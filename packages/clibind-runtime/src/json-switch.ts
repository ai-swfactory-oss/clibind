import type { Printing } from './ending'
import type { OpenCliCommand } from './opencli'
import { readArgv } from './read-argv'

export interface JsonSwitch {
  readonly flag: string
  readonly description: string
}

interface JsonSwitchRead {
  readonly printing: Printing
  readonly words: readonly string[]
}

export const readJsonSwitch = (root: OpenCliCommand, flag: string, argv: readonly string[]): JsonSwitchRead => {
  const othersUpTo = (end: number): number => readArgv(root, argv.slice(0, end)).others.length
  const words = argv.filter((word, index) => word !== flag || othersUpTo(index + 1) === othersUpTo(index))
  return { printing: words.length < argv.length ? 'json' : 'declared', words }
}
