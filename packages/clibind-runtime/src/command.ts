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
  successEnding,
  usageExitOf,
} from './ending'
import { flagWordOf, type OptionGiven, type SwitchGiven } from './flag-word'
import { firstOf, type Found } from './found'
import { type Env, type InputSource, sourceOf, textIn } from './input-source'
import { isTypedList, isTypedValue } from './is-typed-value'
import { END_OF_OPTIONS } from './scalar'
import { switchedBy } from './switch'
import type { Flagged, Switch } from './switch-flags'
import {
  type InputError,
  type ListInput,
  type TypedInput,
  type TypedList,
  typedListOf,
  type TypedValue,
  type TypedValueOf,
  typedValueOf,
  type ValueOfType,
} from './typed-value'
import type { CommandUsageError, VariableUsageError } from './usage'

export type PositionalInput = TypedInput & { readonly kind: 'positional' }

export type OptionInput = TypedInput & Flagged & { readonly kind: 'option'; readonly env: readonly string[] }

export type RepeatedOptionInput = ListInput & Flagged & { readonly kind: 'repeated-option' }

export type RepeatedPositionalInput = ListInput & { readonly kind: 'repeated-positional' }

export interface SwitchInput extends Switch {
  readonly kind: 'switch'
}

export type CommandInput = PositionalInput | RepeatedPositionalInput | OptionInput | RepeatedOptionInput | SwitchInput

export type CommandInputs = Readonly<Record<string, CommandInput>>

export type InputValueOf<A extends CommandInput> = A extends RepeatedOptionInput | RepeatedPositionalInput
  ? readonly ValueOfType<A['type']>[]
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

export type CommandCall<Sdk> = (sdk: Sdk, printing: Printing) => Promise<Ending>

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

type InputValue = TypedValue | TypedList | boolean

type Pending = { readonly kind: 'none' } | { readonly kind: 'option'; readonly flag: string }

interface ReadWords {
  readonly positionals: readonly string[]
  readonly options: readonly OptionGiven[]
  readonly switches: readonly SwitchGiven[]
}

const isValueOf = (input: CommandInput, value: InputValue): boolean => {
  switch (input.kind) {
    case 'switch':
      return typeof value === 'boolean'
    case 'repeated-option':
    case 'repeated-positional':
      return isTypedList(input, value)
    case 'positional':
    case 'option':
      return isTypedValue(input, value)
  }
}

const isInputValues = <I extends CommandInputs>(inputs: I, values: Readonly<Record<string, InputValue>>): values is InputValues<I> =>
  Object.entries(inputs).every(([name, input]) => Object.entries(values).some(([read, value]) => read === name && isValueOf(input, value)))

const readWords = (inputs: CommandInputs, words: readonly string[]): Result<ReadWords, CommandUsageError> => {
  const declared = Object.values(inputs)
  const positionals: string[] = []
  const options: OptionGiven[] = []
  const switches: SwitchGiven[] = []
  let pending: Pending = { kind: 'none' }
  let open = true
  for (const word of words) {
    const read = flagWordOf(declared, word)
    if (pending.kind === 'option') {
      options.push({ kind: 'option-given', flag: pending.flag, text: word })
      pending = { kind: 'none' }
    } else if (!open) positionals.push(word)
    else if (read.kind === 'value-next') pending = { kind: 'option', flag: read.flag }
    else if (read.kind === 'option-given') options.push(read)
    else if (read.kind === 'switch-given') switches.push(read)
    else if (read.kind === 'valued-switch') return err({ kind: 'switch-with-value', flag: read.flag })
    else if (word === END_OF_OPTIONS) open = false
    else if (word.startsWith('-')) return err({ kind: 'unknown-option', flag: word })
    else positionals.push(word)
  }
  return pending.kind === 'none' ? ok({ positionals, options, switches }) : err({ kind: 'option-without-value', flag: pending.flag })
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

const readOption = (input: OptionInput, texts: readonly string[], env: Env): Result<TypedValue, CommandUsageError> => {
  if (texts.length > 1) return err({ kind: 'option-given-twice', flag: input.flag })
  const source = sourceOf(input.env, texts, env)
  return mapErr(sourceError(input, source))(typedValueOf(input, textIn(source)))
}

const readInput = (
  name: string,
  input: CommandInput,
  remaining: readonly string[],
  read: ReadWords,
  env: Env,
): Result<InputValue, CommandUsageError> => {
  switch (input.kind) {
    case 'positional':
      return mapErr(argumentError(name))(typedValueOf(input, firstOf(remaining)))
    case 'repeated-positional':
      return mapErr(argumentError(name))(typedListOf(input, remaining))
    case 'option':
      return readOption(input, textsOf(input.flag, read.options), env)
    case 'repeated-option':
      return mapErr(optionError(input.flag))(typedListOf(input, textsOf(input.flag, read.options)))
    case 'switch': {
      const switched = switchedBy(input.flag, read.switches)
      return ok(switched.kind === 'found' ? switched.value : input.default)
    }
  }
}

const isPositional = ({ kind }: CommandInput): boolean => kind === 'positional' || kind === 'repeated-positional'

export const readInputs = <I extends CommandInputs>(
  inputs: I,
  words: readonly string[],
  env: Env,
): Result<InputValues<I>, CommandUsageError> => {
  const read = readWords(inputs, words)
  if (!read.ok) return read
  const { positionals } = read.value
  const names = Object.entries(inputs).flatMap(([name, input]) => (isPositional(input) ? [name] : []))
  const takesRest = Object.values(inputs).some(input => input.kind === 'repeated-positional')
  const extra = takesRest ? [] : positionals.slice(names.length)
  if (extra.length > 0) return err({ kind: 'unexpected-arguments', words: extra })
  const values: Record<string, InputValue> = {}
  for (const [name, input] of Object.entries(inputs)) {
    const remaining = positionals.filter((_, index) => index >= names.indexOf(name))
    const value = readInput(name, input, remaining, read.value, env)
    if (!value.ok) return value
    values[name] = value.value
  }
  return isInputValues(inputs, values) ? ok(values) : err({ kind: 'unreadable-input' })
}

export const createCommand = <Sdk, const I extends CommandInputs, T, F extends CommandFailure>(
  definition: CommandDefinition<I, T, F>,
  run: (sdk: Sdk, input: InputValues<I>) => Promise<Result<T, F>>,
): Command<Sdk> => ({
  words: definition.words,
  usageExit: usageExitOf(definition.exits),
  defectExit: defectExitOf(definition.exits),
  prepare: (words, env) => {
    const input = readInputs(definition.input, words, env)
    if (!input.ok) return input
    return ok(async (sdk: Sdk, printing: Printing) => {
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
