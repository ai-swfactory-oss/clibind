import type { Printing } from './ending'
import type { OpenCliCommand } from './opencli'
import { isOwnFlag, readArgv } from './read-argv'
import { isOfRootCommand } from './root-command'

export interface JsonSwitch {
  readonly flag: string
  readonly description: string
}

interface JsonSwitchRead {
  readonly printing: Printing
  readonly words: readonly string[]
}

const withoutRootFlag = (root: OpenCliCommand, flag: string): OpenCliCommand => ({
  ...root,
  options: root.options.flatMap(option =>
    isOfRootCommand(option)
      ? [option.name, ...option.aliases].filter(name => name !== flag).map(name => ({ ...option, name, aliases: [], metadata: [] }))
      : [option],
  ),
})

export const readJsonSwitch = (cli: OpenCliCommand, flag: string, argv: readonly string[]): JsonSwitchRead => {
  const root = withoutRootFlag(cli, flag)
  if (readArgv(root, argv).path.length === 1 && isOwnFlag(readArgv(cli, []), flag)) return { printing: 'declared', words: argv }
  const isSwitch = (word: string, index: number): boolean => {
    if (word !== flag) return false
    const before = readArgv(root, argv.slice(0, index))
    return !isOwnFlag(before, flag) && readArgv(root, argv.slice(0, index + 1)).others.length > before.others.length
  }
  const words = argv.filter((word, index) => !isSwitch(word, index))
  return { printing: words.length < argv.length ? 'json' : 'declared', words }
}
