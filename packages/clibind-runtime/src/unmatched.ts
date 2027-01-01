import { firstOf, type Found } from './found'
import type { OpenCliCommand, OpenCliOption } from './opencli'
import { flagsIn, readArgv } from './read-argv'
import { isOfRootCommand } from './root-command'
import { END_OF_OPTIONS } from './scalar'
import { flagNameOf, shownWord } from './shown-word'
import type { UsageError } from './usage'

interface Leading {
  readonly flag: Found<string>
  readonly rest: readonly string[]
}

const leadingOptions = (options: readonly OpenCliOption[], words: readonly string[]): Leading => {
  let flag: Found<string> = { kind: 'not-found' }
  let isValue = false
  for (const [index, word] of words.entries()) {
    if (isValue) isValue = false
    else if (word === END_OF_OPTIONS || !word.startsWith('-')) return { flag, rest: words.slice(index) }
    else {
      const owner = firstOf(options.filter(option => flagsIn(option).includes(flagNameOf(word))))
      if (owner.kind === 'found') {
        if (flag.kind === 'not-found') flag = { kind: 'found', value: owner.value.name }
        isValue = owner.value.arguments.length > 0 && flagNameOf(word) === word
      }
    }
  }
  return { flag, rest: [] }
}

const isGroup = ({ commands, exitCodes }: OpenCliCommand): boolean => commands.length > 0 && exitCodes.length === 0

export const unknownCommand = (root: OpenCliCommand, words: readonly string[]): UsageError => {
  const { path, others } = readArgv(root, words)
  return { kind: 'unknown-command', words: [...path.slice(1), ...others.slice(0, 1).map(shownWord)] }
}

export const strayWordError = (root: OpenCliCommand, words: readonly string[]): UsageError => {
  const { flag, rest } = leadingOptions(root.options.filter(isOfRootCommand), words)
  if (rest[0] === END_OF_OPTIONS) return { kind: 'unknown-command', words: rest.slice(0, 2).map(shownWord) }
  const commands = { ...root, options: [] }
  const { path, command, others } = readArgv(commands, rest)
  const matched = path.slice(1)
  const isCommand = matched.length > 0 && (!isGroup(command) || others.slice(0, 1).every(word => word.startsWith('-')))
  return flag.kind === 'found' && isCommand
    ? { kind: 'option-before-command', flag: flag.value, words: matched }
    : unknownCommand(commands, rest)
}
