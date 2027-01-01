import { firstOf, type Found } from './found'
import type { OpenCliCommand, OpenCliOption } from './opencli'
import { flagsIn, readArgv } from './read-argv'
import { isOfRootCommand } from './root-command'
import { END_OF_OPTIONS } from './scalar'
import { flagNameOf, shownWord } from './shown-word'
import type { CommandUsageError, UsageError } from './usage'

interface Leading {
  readonly flag: Found<string>
  readonly rest: readonly string[]
}

const ownerOf = (options: readonly OpenCliOption[], word: string): Found<OpenCliOption> =>
  firstOf(options.filter(option => flagsIn(option).includes(flagNameOf(word))))

const leadingOptions = (options: readonly OpenCliOption[], words: readonly string[]): Leading => {
  let flag: Found<string> = { kind: 'not-found' }
  let isValue = false
  for (const [index, word] of words.entries()) {
    if (isValue) isValue = false
    else {
      const owner = ownerOf(options, word)
      if (owner.kind === 'not-found') return { flag, rest: words.slice(index) }
      if (flag.kind === 'not-found') flag = { kind: 'found', value: owner.value.name }
      isValue = owner.value.arguments.length > 0 && flagNameOf(word) === word
    }
  }
  return { flag, rest: [] }
}

interface Refusal {
  readonly read: readonly string[]
  readonly refused: Found<string>
}

export const refusalOf = (root: OpenCliCommand, words: readonly string[], error: CommandUsageError): Refusal => {
  const { command, others } = readArgv({ ...root, options: root.options.filter(isOfRootCommand) }, words)
  if (error.kind !== 'unknown-option') return { read: others, refused: { kind: 'not-found' } }
  const index = others.findIndex(word => shownWord(word) === error.flag && ownerOf(command.options, word).kind === 'not-found')
  return index < 0 ? { read: [], refused: { kind: 'not-found' } } : { read: others.slice(0, index), refused: firstOf(others.slice(index)) }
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
