import type { GivenOrAbsent } from './presence'
import type { ScalarType } from './scalar'

export type VariableUsageError =
  | { readonly kind: 'mistyped-variable'; readonly env: string; readonly type: ScalarType }
  | { readonly kind: 'unlisted-variable'; readonly env: string; readonly values: readonly string[] }

export type GlobalUsageError =
  | VariableUsageError
  | { readonly kind: 'missing-global-option'; readonly flag: string; readonly env: readonly string[] }
  | { readonly kind: 'global-option-without-value'; readonly flag: string }
  | { readonly kind: 'global-option-given-twice'; readonly flag: string }
  | { readonly kind: 'global-switch-with-value'; readonly flag: string }
  | { readonly kind: 'mistyped-global-option'; readonly flag: string; readonly type: ScalarType; readonly text: GivenOrAbsent<string> }
  | {
      readonly kind: 'unlisted-global-option'
      readonly flag: string
      readonly values: readonly string[]
      readonly text: GivenOrAbsent<string>
    }
  | { readonly kind: 'misplaced-global-option'; readonly word: string }
  | { readonly kind: 'missing-variable'; readonly env: readonly string[] }
  | { readonly kind: 'unreadable-global-options' }

export type StdinReader = { readonly kind: 'option'; readonly flag: string } | { readonly kind: 'argument'; readonly name: string }

export type CommandUsageError =
  | VariableUsageError
  | { readonly kind: 'missing-option'; readonly flag: string }
  | { readonly kind: 'unset-option'; readonly flag: string; readonly env: readonly string[] }
  | { readonly kind: 'option-without-value'; readonly flag: string }
  | { readonly kind: 'option-given-twice'; readonly flag: string }
  | { readonly kind: 'switch-with-value'; readonly flag: string }
  | { readonly kind: 'unknown-option'; readonly flag: GivenOrAbsent<string> }
  | { readonly kind: 'mistyped-option'; readonly flag: string; readonly type: ScalarType; readonly text: GivenOrAbsent<string> }
  | { readonly kind: 'unlisted-option'; readonly flag: string; readonly values: readonly string[]; readonly text: GivenOrAbsent<string> }
  | { readonly kind: 'missing-argument'; readonly name: string }
  | { readonly kind: 'mistyped-argument'; readonly name: string; readonly type: ScalarType; readonly text: GivenOrAbsent<string> }
  | { readonly kind: 'unlisted-argument'; readonly name: string; readonly values: readonly string[]; readonly text: GivenOrAbsent<string> }
  | {
      readonly kind: 'unexpected-arguments'
      readonly command: readonly string[]
      readonly takes: number
      readonly given: number
    }
  | { readonly kind: 'unreadable-input' }
  | { readonly kind: 'missing-terminal'; readonly words: readonly string[] }
  | { readonly kind: 'stdin-read-twice'; readonly reader: StdinReader }
  | { readonly kind: 'stdin-not-json' }

export type UsageError =
  | GlobalUsageError
  | CommandUsageError
  | { readonly kind: 'missing-command'; readonly words: readonly string[] }
  | { readonly kind: 'unknown-command'; readonly words: readonly string[]; readonly word: GivenOrAbsent<string> }
  | { readonly kind: 'option-before-command'; readonly flag: string; readonly words: readonly string[] }

const listed = (values: readonly string[]): string => values.map(value => `'${value}'`).join(', ')

const either = (names: readonly string[]): string => names.join(' or ')

interface Sources {
  readonly flag: string
  readonly env: readonly string[]
}

const sourcesText = ({ flag, env }: Sources): string => (env.length === 0 ? '' : `: pass ${flag} or set ${either(env)}`)

const readerText = (reader: StdinReader): string =>
  reader.kind === 'option' ? `the option ${reader.flag}` : `the argument <${reader.name}>`

const commandText = (words: readonly string[]): string => (words.length === 0 ? 'this command' : `the command '${words.join(' ')}'`)

const argumentsText = (count: number): string => {
  if (count === 0) return 'no arguments'
  return count === 1 ? '1 argument' : `${String(count)} arguments`
}

const notText = (text: GivenOrAbsent<string>): string => (text.kind === 'given' ? `, not '${text.value}'` : '')

const unmatchedText = (words: readonly string[], word: GivenOrAbsent<string>): string => {
  if (word.kind === 'given') return `no command matches '${[...words, word.value].join(' ')}'`
  return words.length === 0 ? 'no command matches: an option is unknown' : `no command matches the word after '${words.join(' ')}'`
}

export const usageMessage = (error: UsageError): string => {
  switch (error.kind) {
    case 'missing-global-option':
      return `the global option ${error.flag} is missing${sourcesText(error)}`
    case 'global-option-without-value':
      return `the global option ${error.flag} needs a value`
    case 'global-option-given-twice':
      return `the global option ${error.flag} is given more than once`
    case 'global-switch-with-value':
      return `the global switch ${error.flag} takes no value`
    case 'mistyped-global-option':
      return `the global option ${error.flag} takes a ${error.type}${notText(error.text)}`
    case 'unlisted-global-option':
      return `the global option ${error.flag} takes one of ${listed(error.values)}${notText(error.text)}`
    case 'misplaced-global-option':
      return `${error.word} is a global option: put it before the command and its options`
    case 'missing-variable':
      return `the environment variable ${either(error.env)} is not set`
    case 'mistyped-variable':
      return `the environment variable ${error.env} does not hold a ${error.type}`
    case 'unlisted-variable':
      return `the environment variable ${error.env} does not hold one of ${listed(error.values)}`
    case 'unreadable-global-options':
      return 'the global options could not be read'
    case 'missing-option':
      return `the option ${error.flag} is missing`
    case 'unset-option':
      return `the option ${error.flag} is missing${sourcesText(error)}`
    case 'option-without-value':
      return `the option ${error.flag} needs a value`
    case 'option-given-twice':
      return `the option ${error.flag} is given more than once`
    case 'switch-with-value':
      return `the switch ${error.flag} takes no value`
    case 'unknown-option':
      return error.flag.kind === 'given' ? `the option ${error.flag.value} is unknown` : 'an option is unknown'
    case 'mistyped-option':
      return `the option ${error.flag} takes a ${error.type}${notText(error.text)}`
    case 'unlisted-option':
      return `the option ${error.flag} takes one of ${listed(error.values)}${notText(error.text)}`
    case 'missing-argument':
      return `the argument <${error.name}> is missing`
    case 'mistyped-argument':
      return `the argument <${error.name}> takes a ${error.type}${notText(error.text)}`
    case 'unlisted-argument':
      return `the argument <${error.name}> takes one of ${listed(error.values)}${notText(error.text)}`
    case 'unexpected-arguments':
      return `${commandText(error.command)} takes ${argumentsText(error.takes)}, but ${String(error.given)} ${error.given === 1 ? 'is' : 'are'} given`
    case 'unreadable-input':
      return 'the input could not be read'
    case 'missing-terminal':
      return `${commandText(error.words)} needs a terminal: stdin and stdout must both be one`
    case 'stdin-read-twice':
      return `${readerText(error.reader)} reads stdin a second time`
    case 'stdin-not-json':
      return 'stdin is not valid JSON'
    case 'missing-command':
      return error.words.length === 0 ? 'no command is given' : `no command is given after '${error.words.join(' ')}'`
    case 'unknown-command':
      return unmatchedText(error.words, error.word)
    case 'option-before-command':
      return `${error.flag} is given before '${error.words.join(' ')}': put the command first, then its own options`
  }
}
