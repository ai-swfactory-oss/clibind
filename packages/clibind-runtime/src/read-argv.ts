import { firstOf } from './found'
import type { OpenCliCommand, OpenCliOption } from './opencli'
import { isOfRootCommand } from './root-command'
import { RUNTIME_FLAGS } from './runtime-flags'
import { END_OF_OPTIONS } from './scalar'

export interface ReadArgv {
  readonly path: readonly string[]
  readonly command: OpenCliCommand
  readonly others: readonly string[]
}

export const flagsIn = ({ name, aliases, metadata }: OpenCliOption): readonly string[] => [
  name,
  ...aliases,
  ...metadata.filter(entry => entry.name === 'negation').map(({ value }) => String(value)),
]

export const flagsOfAll = ({ options, commands }: OpenCliCommand): readonly string[] => [
  ...options.flatMap(flagsIn),
  ...commands.flatMap(flagsOfAll),
]

const isGlobal = ({ options }: OpenCliCommand, word: string): boolean => {
  const owners = options.filter(option => flagsIn(option).some(flag => word === flag || word.startsWith(`${flag}=`)))
  return RUNTIME_FLAGS.includes(word) || (owners.length > 0 && !owners.some(isOfRootCommand))
}

const takesValue = ({ options }: OpenCliCommand, word: string): boolean =>
  options.some(option => [option.name, ...option.aliases].includes(word) && option.arguments.length > 0)

export const readArgv = (root: OpenCliCommand, words: readonly string[]): ReadArgv => {
  const others: string[] = []
  let path: readonly string[] = [root.name]
  let command = root
  let isValue = false
  let isMatching = true
  for (const word of words) {
    if (isValue) isValue = false
    else if (word === END_OF_OPTIONS) return { path, command, others: [...others, word] }
    else if (takesValue(command, word)) {
      isValue = true
      isMatching = isMatching && path.length === 1 && isGlobal(root, word)
    } else {
      const child = firstOf(isMatching ? command.commands.filter(candidate => candidate.name === word) : [])
      if (child.kind === 'found') {
        path = [...path, word]
        command = child.value
      } else {
        others.push(word)
        isMatching = isMatching && path.length === 1 && isGlobal(root, word)
      }
    }
  }
  return { path, command, others }
}

export const isOwnFlag = ({ path, command }: ReadArgv, flag: string): boolean =>
  command.options.some(option => (path.length > 1 || isOfRootCommand(option)) && flagsIn(option).includes(flag))
