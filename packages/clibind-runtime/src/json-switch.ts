import type { Printing } from './ending'
import type { OpenCliCommand } from './opencli'
import { isOwnFlag, readArgv } from './read-argv'
import { isOfRootCommand, ROOT_COMMAND } from './root-command'

export interface JsonSwitch {
  readonly flag: string
  readonly description: string
}

interface JsonSwitchRead {
  readonly printing: Printing
  readonly hasValue: boolean
  readonly words: readonly string[]
}

const withoutRootFlag = (root: OpenCliCommand, flag: string): OpenCliCommand => ({
  ...root,
  options: root.options.flatMap(option =>
    isOfRootCommand(option)
      ? [option.name, ...option.aliases]
          .filter(name => name !== flag)
          .map(name => ({ ...option, name, aliases: [], metadata: [{ name: ROOT_COMMAND, value: true }] }))
      : [option],
  ),
})

export const readJsonSwitch = (cli: OpenCliCommand, flag: string, argv: readonly string[]): JsonSwitchRead => {
  const root = withoutRootFlag(cli, flag)
  if (readArgv(root, argv).path.length === 1 && isOwnFlag(readArgv(cli, []), flag)) {
    return { printing: 'declared', hasValue: false, words: argv }
  }
  const words: string[] = []
  const switches: string[] = []
  for (const word of argv) {
    const before = readArgv(root, words)
    const isRead = readArgv(root, [...words, word]).others.length > before.others.length
    const isSwitch = isRead && !isOwnFlag(before, flag) && (word === flag || word.startsWith(`${flag}=`))
    if (isSwitch) switches.push(word)
    else words.push(word)
  }
  return { printing: switches.includes(flag) ? 'json' : 'declared', hasValue: switches.some(word => word !== flag), words }
}
