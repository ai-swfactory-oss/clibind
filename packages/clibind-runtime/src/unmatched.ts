import { firstOf, type Found } from './found'
import type { OpenCliCommand, OpenCliOption } from './opencli'
import { given, type GivenOrAbsent } from './presence'
import { flagsIn, flagsOfAll, readArgv } from './read-argv'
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

const isShownAs = (flag: GivenOrAbsent<string>, shown: GivenOrAbsent<string>): boolean =>
  flag.kind === 'given' ? shown.kind === 'given' && shown.value === flag.value : shown.kind === 'absent'

interface Refusal {
  readonly read: readonly string[]
  readonly refused: Found<string>
}

export const refusalOf = (root: OpenCliCommand, words: readonly string[], error: CommandUsageError): Refusal => {
  const { command, others } = readArgv({ ...root, options: root.options.filter(isOfRootCommand) }, words)
  if (error.kind !== 'unknown-option') return { read: others, refused: { kind: 'not-found' } }
  const flags = flagsOfAll(root)
  const index = others.findIndex(
    word => isShownAs(error.flag, shownWord(flags, word)) && ownerOf(command.options, word).kind === 'not-found',
  )
  return index < 0 ? { read: [], refused: { kind: 'not-found' } } : { read: others.slice(0, index), refused: firstOf(others.slice(index)) }
}

const isGroup = ({ commands, exitCodes }: OpenCliCommand): boolean => commands.length > 0 && exitCodes.length === 0

const unmatched = (words: readonly string[], word: Found<string>, flags: readonly string[]): UsageError =>
  word.kind === 'found'
    ? { kind: 'unknown-command', words, word: shownWord(flags, word.value) }
    : { kind: 'unknown-command', words: words.slice(0, -1), word: given(words.slice(-1).join('')) }

export const unknownCommand = (root: OpenCliCommand, words: readonly string[], flags: readonly string[]): UsageError => {
  const { path, others } = readArgv(root, words)
  return unmatched(path.slice(1), firstOf(others), flags)
}

export const strayWordError = (root: OpenCliCommand, words: readonly string[]): UsageError => {
  const { flag, rest } = leadingOptions(root.options.filter(isOfRootCommand), words)
  const flags = flagsOfAll(root)
  if (rest[0] === END_OF_OPTIONS) return unmatched(rest.slice(0, 1), firstOf(rest.slice(1)), flags)
  const commands = { ...root, options: [] }
  const { path, command, others } = readArgv(commands, rest)
  const matched = path.slice(1)
  const isCommand = matched.length > 0 && (!isGroup(command) || others.slice(0, 1).every(word => word.startsWith('-')))
  return flag.kind === 'found' && isCommand
    ? { kind: 'option-before-command', flag: flag.value, words: matched }
    : unknownCommand(commands, rest, flags)
}
