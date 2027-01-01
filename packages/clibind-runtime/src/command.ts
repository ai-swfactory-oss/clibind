import { err, mapErr, ok, type Result } from '@ai-swfactory-oss/fp'
import type { ExitCode } from '@ai-swfactory-oss/process'

import {
  type CommandExit,
  type CommandFailure,
  defectExitOf,
  type Ending,
  failureEnding,
  type OutputFormOf,
  type Printing,
  refused,
  successEnding,
  usageExitOf,
} from './ending'
import { flagWordOf, type OptionGiven, type SwitchGiven } from './flag-word'
import { firstOf, type Found } from './found'
import { type Env, type InputSource, sourceOf, textIn } from './input-source'
import { isTypedList, isTypedValue } from './is-typed-value'
import type { JsonValue } from './json'
import { END_OF_OPTIONS } from './scalar'
import { shownWord } from './shown-word'
import { type ContentValue, contentValueOf, holdsDash, isDash, type ReadStdin, type StdinValueOf, stdinValueOf } from './stdin'
import { type PathOrContent, type PathOrStdinInput, type PathOrStdinType, type StdinInput, takesDash } from './stdin-input'
import { switchedBy } from './switch'
import type { Flagged, Switch } from './switch-flags'
import {
  type InputError,
  type InputType,
  type ListInput,
  type PresentValue,
  type TypedInput,
  type TypedList,
  typedListOf,
  type TypedValue,
  type TypedValueOf,
  typedValueOf,
  type ValueOfType,
} from './typed-value'
import type { CommandUsageError, StdinReader, VariableUsageError } from './usage'

export type PositionalInput = (TypedInput | PathOrStdinInput) & { readonly kind: 'positional' }

export type OptionInput = (TypedInput | PathOrStdinInput) & Flagged & { readonly kind: 'option'; readonly env: readonly string[] }

export type RepeatedOptionInput = (ListInput | PathOrStdinInput) & Flagged & { readonly kind: 'repeated-option' }

export type RepeatedPositionalInput = (ListInput | PathOrStdinInput) & { readonly kind: 'repeated-positional' }

export interface SwitchInput extends Switch {
  readonly kind: 'switch'
}

export type CommandInput = PositionalInput | RepeatedPositionalInput | OptionInput | RepeatedOptionInput | SwitchInput | StdinInput

export type CommandInputs = Readonly<Record<string, CommandInput>>

type WordOf<T> = T extends PathOrStdinType ? PathOrContent : T extends InputType ? ValueOfType<T> : never

export type InputValueOf<A extends CommandInput> = A extends StdinInput
  ? StdinValueOf<A['format']>
  : A extends RepeatedOptionInput | RepeatedPositionalInput
    ? readonly WordOf<A['type']>[]
    : A extends PathOrStdinInput
      ? PresentValue<A['presence']['kind'], PathOrContent>
      : A extends TypedInput
        ? TypedValueOf<A>
        : boolean

export type InputValues<I extends CommandInputs> = { readonly [K in keyof I]: InputValueOf<I[K]> }

export interface CommandDefinition<I extends CommandInputs, T, F extends CommandFailure> {
  readonly words: readonly string[]
  readonly input: I
  readonly output: OutputFormOf<T>
  readonly exits: readonly CommandExit<F['kind']>[]
}

export type CommandCall<Sdk> = (sdk: Sdk, printing: Printing, readStdin: ReadStdin) => Promise<Ending>

export interface Command<Sdk> {
  readonly words: readonly string[]
  readonly usageExit: ExitCode
  readonly defectExit: ExitCode
  readonly prepare: (words: readonly string[], env: Env) => Result<CommandCall<Sdk>, CommandUsageError>
}

export type DefineCommand<Sdk> = <const I extends CommandInputs, T, F extends CommandFailure>(
  definition: CommandDefinition<I, T, F>,
  run: (sdk: Sdk, input: InputValues<I>) => Promise<Result<T, F>>,
) => Command<Sdk>

interface CommandShape {
  readonly words: readonly string[]
  readonly input: CommandInputs
}

type WordValue = TypedValue | TypedList | boolean

type WordValues = Readonly<Record<string, WordValue>>

type InputValue = WordValue | ContentValue | JsonValue

type Pending = { readonly kind: 'none' } | { readonly kind: 'option'; readonly flag: string }

interface ReadWords {
  readonly positionals: readonly string[]
  readonly options: readonly OptionGiven[]
  readonly switches: readonly SwitchGiven[]
  readonly readers: readonly StdinReader[]
}

const wordInput = (input: TypedInput | PathOrStdinInput): TypedInput =>
  takesDash(input) ? { type: 'string', presence: input.presence } : input

const wordsInput = (input: ListInput | PathOrStdinInput): ListInput =>
  takesDash(input) ? { type: 'string', presence: input.presence } : input

const isValueOf = (input: CommandInput, value: WordValue): boolean => {
  switch (input.kind) {
    case 'switch':
      return typeof value === 'boolean'
    case 'repeated-option':
    case 'repeated-positional':
      return isTypedList(wordsInput(input), value)
    case 'positional':
    case 'option':
      return isTypedValue(wordInput(input), value)
    case 'stdin':
      return true
  }
}

const areWordValues = (inputs: CommandInputs, values: WordValues): boolean =>
  Object.entries(inputs).every(
    ([name, input]) => input.kind === 'stdin' || Object.entries(values).some(([read, value]) => read === name && isValueOf(input, value)),
  )

const isInputValues = <I extends CommandInputs>(inputs: I, values: Readonly<Record<string, InputValue>>): values is InputValues<I> =>
  Object.keys(inputs).every(name => Object.hasOwn(values, name))

const isPositional = ({ kind }: CommandInput): boolean => kind === 'positional' || kind === 'repeated-positional'

const hasDash = (input: CommandInput): boolean => input.kind !== 'switch' && input.kind !== 'stdin' && takesDash(input)

const isOptionOf = (input: CommandInput, flag: string): boolean =>
  (input.kind === 'option' || input.kind === 'repeated-option') && input.flag === flag

const positionalAt = (inputs: CommandInputs, index: number): readonly string[] => {
  const places = Object.entries(inputs).filter(([, input]) => isPositional(input))
  const last = places.slice(-1).filter(([, { kind }]) => kind === 'repeated-positional' && index >= places.length)
  return [...places.slice(index, index + 1), ...last].flatMap(([name, input]) => (hasDash(input) ? [name] : []))
}

const readWords = (inputs: CommandInputs, words: readonly string[], flags: readonly string[]): Result<ReadWords, CommandUsageError> => {
  const declared = Object.values(inputs)
  const positionals: string[] = []
  const options: OptionGiven[] = []
  const switches: SwitchGiven[] = []
  const readers: StdinReader[] = []
  let pending: Pending = { kind: 'none' }
  let open = true
  const giveOption = (option: OptionGiven): void => {
    options.push(option)
    if (isDash(option.text) && declared.some(input => isOptionOf(input, option.flag) && hasDash(input)))
      readers.push({ kind: 'option', flag: option.flag })
  }
  for (const word of words) {
    const read = flagWordOf(declared, word)
    const argument = isDash(word) ? positionalAt(inputs, positionals.length) : []
    if (pending.kind === 'option') {
      giveOption({ kind: 'option-given', flag: pending.flag, text: word })
      pending = { kind: 'none' }
    } else if (argument.length > 0) {
      positionals.push(word)
      readers.push(...argument.map((name): StdinReader => ({ kind: 'argument', name })))
    } else if (!open) positionals.push(word)
    else if (read.kind === 'value-next') pending = { kind: 'option', flag: read.flag }
    else if (read.kind === 'option-given') giveOption(read)
    else if (read.kind === 'switch-given') switches.push(read)
    else if (read.kind === 'valued-switch') return err({ kind: 'switch-with-value', flag: read.flag })
    else if (word === END_OF_OPTIONS) open = false
    else if (word.startsWith('-')) return err({ kind: 'unknown-option', flag: shownWord(flags, word) })
    else positionals.push(word)
  }
  return pending.kind === 'none'
    ? ok({ positionals, options, switches, readers })
    : err({ kind: 'option-without-value', flag: pending.flag })
}

const argumentError =
  (name: string) =>
  (error: InputError): CommandUsageError => {
    switch (error.kind) {
      case 'missing':
        return { kind: 'missing-argument', name }
      case 'mistyped':
        return { kind: 'mistyped-argument', name, type: error.type, text: error.text }
      case 'unlisted':
        return { kind: 'unlisted-argument', name, values: error.values, text: error.text }
    }
  }

const optionError =
  (flag: string) =>
  (error: InputError): CommandUsageError => {
    switch (error.kind) {
      case 'missing':
        return { kind: 'missing-option', flag }
      case 'mistyped':
        return { kind: 'mistyped-option', flag, type: error.type, text: error.text }
      case 'unlisted':
        return { kind: 'unlisted-option', flag, values: error.values, text: error.text }
    }
  }

const variableError = (env: string, error: Exclude<InputError, { readonly kind: 'missing' }>): VariableUsageError =>
  error.kind === 'mistyped'
    ? { kind: 'mistyped-variable', env, type: error.type }
    : { kind: 'unlisted-variable', env, values: error.values }

const missingOption = ({ flag, env }: OptionInput): CommandUsageError =>
  env.length === 0 ? { kind: 'missing-option', flag } : { kind: 'unset-option', flag, env }

const sourceError =
  (input: OptionInput, source: InputSource) =>
  (error: InputError): CommandUsageError => {
    if (error.kind === 'missing') return missingOption(input)
    return source.kind === 'variable-text' ? variableError(source.name, error) : optionError(input.flag)(error)
  }

const textsOf = (flag: string, options: readonly OptionGiven[]): readonly string[] =>
  options.filter(option => option.flag === flag).map(({ text }) => text)

const readOption = (
  input: OptionInput,
  texts: readonly string[],
  env: Env,
  flags: readonly string[],
): Result<TypedValue, CommandUsageError> => {
  if (texts.length > 1) return err({ kind: 'option-given-twice', flag: input.flag })
  const source = sourceOf(input.env, texts, env)
  return mapErr(sourceError(input, source))(typedValueOf(wordInput(input), textIn(source), flags))
}

const readInput = (
  name: string,
  input: Exclude<CommandInput, StdinInput>,
  remaining: readonly string[],
  read: ReadWords,
  env: Env,
  flags: readonly string[],
): Result<WordValue, CommandUsageError> => {
  switch (input.kind) {
    case 'positional':
      return mapErr(argumentError(name))(typedValueOf(wordInput(input), firstOf(remaining), flags))
    case 'repeated-positional':
      return mapErr(argumentError(name))(typedListOf(wordsInput(input), remaining, flags))
    case 'option':
      return readOption(input, textsOf(input.flag, read.options), env, flags)
    case 'repeated-option':
      return mapErr(optionError(input.flag))(typedListOf(wordsInput(input), textsOf(input.flag, read.options), flags))
    case 'switch': {
      const switched = switchedBy(input.flag, read.switches)
      return ok(switched.kind === 'found' ? switched.value : input.default)
    }
  }
}

export const readInputs = (
  { words: command, input: inputs }: CommandShape,
  words: readonly string[],
  env: Env,
  flags: readonly string[],
): Result<WordValues, CommandUsageError> => {
  const read = readWords(inputs, words, flags)
  if (!read.ok) return read
  const { positionals } = read.value
  const names = Object.entries(inputs).flatMap(([name, input]) => (isPositional(input) ? [name] : []))
  const takesRest = Object.values(inputs).some(input => input.kind === 'repeated-positional')
  if (!takesRest && positionals.length > names.length)
    return err({ kind: 'unexpected-arguments', command, takes: names.length, given: positionals.length })
  const values: Record<string, WordValue> = {}
  for (const [name, input] of Object.entries(inputs)) {
    if (input.kind === 'stdin') continue
    const remaining = positionals.filter((_, index) => index >= names.indexOf(name))
    const value = readInput(name, input, remaining, read.value, env, flags)
    if (!value.ok) return value
    values[name] = value.value
  }
  const [, second] = read.value.readers
  if (second !== undefined) return err({ kind: 'stdin-read-twice', reader: second })
  return areWordValues(inputs, values) ? ok(values) : err({ kind: 'unreadable-input' })
}

const readsStdin = (input: CommandInput, word: WordValue | undefined): boolean =>
  input.kind === 'stdin' || (word !== undefined && hasDash(input) && holdsDash(word))

export const filledInputs = async <I extends CommandInputs>(
  inputs: I,
  words: WordValues,
  readStdin: ReadStdin,
): Promise<Result<InputValues<I>, CommandUsageError>> => {
  const entries = Object.entries(inputs)
  const stdin = entries.some(([name, input]) => readsStdin(input, words[name])) ? await readStdin() : ''
  const values: Record<string, InputValue> = {}
  for (const [name, input] of entries) {
    const word = words[name]
    if (input.kind === 'stdin') {
      const value = stdinValueOf(input.format, stdin)
      if (!value.ok) return err({ kind: 'stdin-not-json' })
      values[name] = value.value
    } else if (word !== undefined) values[name] = hasDash(input) ? contentValueOf(word, stdin) : word
  }
  return isInputValues(inputs, values) ? ok(values) : err({ kind: 'unreadable-input' })
}

export const createCommand = <Sdk, const I extends CommandInputs, T, F extends CommandFailure>(
  definition: CommandDefinition<I, T, F>,
  run: (sdk: Sdk, input: InputValues<I>) => Promise<Result<T, F>>,
  flags: readonly string[],
): Command<Sdk> => ({
  words: definition.words,
  usageExit: usageExitOf(definition.exits),
  defectExit: defectExitOf(definition.exits),
  prepare: (words, env) => {
    const read = readInputs(definition, words, env, flags)
    if (!read.ok) return read
    return ok(async (sdk: Sdk, printing: Printing, readStdin: ReadStdin) => {
      const input = await filledInputs(definition.input, read.value, readStdin)
      if (!input.ok) return refused(printing, usageExitOf(definition.exits), input.error)
      const result = await run(sdk, input.value)
      return result.ok
        ? successEnding(definition.output, printing, definition.exits, result.value)
        : failureEnding(definition.output, printing, definition.exits, result.error)
    })
  },
})

const startsWith = (words: readonly string[], prefix: readonly string[]): boolean => prefix.every((word, index) => words[index] === word)

export const commandFor = <Sdk>(commands: readonly Command<Sdk>[], words: readonly string[]): Found<Command<Sdk>> =>
  firstOf(commands.filter(candidate => startsWith(words, candidate.words)).sort((left, right) => right.words.length - left.words.length))
