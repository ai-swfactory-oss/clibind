import { err, mapErr, ok, type Result } from '@ai-swfactory-oss/fp'

import {
  type CommandFailure,
  type Ending,
  failureEnding,
  type FailureExit,
  type OutputFormOf,
  type Printing,
  successEnding,
} from './ending'
import { flagWordOf, type OptionGiven, type SwitchGiven } from './flag-word'
import { firstOf, type Found, lastOf } from './found'
import { isTypedValue } from './is-typed-value'
import { END_OF_OPTIONS } from './scalar'
import { switchedBy } from './switch'
import type { Flagged, Switch } from './switch-flags'
import { type InputError, type TypedInput, type TypedValue, type TypedValueOf, typedValueOf } from './typed-value'
import type { CommandUsageError } from './usage'

export type PositionalInput = TypedInput & { readonly kind: 'positional' }

export type OptionInput = TypedInput & Flagged & { readonly kind: 'option' }

export interface SwitchInput extends Switch {
  readonly kind: 'switch'
}

export type CommandInput = PositionalInput | OptionInput | SwitchInput

export type CommandInputs = Readonly<Record<string, CommandInput>>

export type InputValueOf<A extends CommandInput> = A extends TypedInput ? TypedValueOf<A> : boolean

export type InputValues<I extends CommandInputs> = { readonly [K in keyof I]: InputValueOf<I[K]> }

export interface CommandDefinition<I extends CommandInputs, T, F extends CommandFailure> {
  readonly words: readonly string[]
  readonly input: I
  readonly output: OutputFormOf<T>
  readonly exits: readonly FailureExit<F['kind']>[]
}

export type CommandCall<Sdk> = (sdk: Sdk, printing: Printing) => Promise<Ending>

export interface Command<Sdk> {
  readonly words: readonly string[]
  readonly prepare: (words: readonly string[]) => Result<CommandCall<Sdk>, CommandUsageError>
}

export type DefineCommand<Sdk> = <const I extends CommandInputs, T, F extends CommandFailure>(
  definition: CommandDefinition<I, T, F>,
  run: (sdk: Sdk, input: InputValues<I>) => Promise<Result<T, F>>,
) => Command<Sdk>

type InputValue = TypedValue | boolean

type Pending = { readonly kind: 'none' } | { readonly kind: 'option'; readonly flag: string }

interface ReadWords {
  readonly positionals: readonly string[]
  readonly options: readonly OptionGiven[]
  readonly switches: readonly SwitchGiven[]
}

const isValueOf = (input: CommandInput, value: InputValue): boolean =>
  input.kind === 'switch' ? typeof value === 'boolean' : isTypedValue(input, value)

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

const textOf = (flag: string, options: readonly OptionGiven[]): Found<string> =>
  lastOf(options.filter(option => option.flag === flag).map(({ text }) => text))

const readInput = (name: string, input: CommandInput, argument: Found<string>, read: ReadWords): Result<InputValue, CommandUsageError> => {
  switch (input.kind) {
    case 'positional':
      return mapErr(argumentError(name))(typedValueOf(input, argument))
    case 'option':
      return mapErr(optionError(input.flag))(typedValueOf(input, textOf(input.flag, read.options)))
    case 'switch': {
      const switched = switchedBy(input.flag, read.switches)
      return ok(switched.kind === 'found' ? switched.value : input.default)
    }
  }
}

export const readInputs = <I extends CommandInputs>(inputs: I, words: readonly string[]): Result<InputValues<I>, CommandUsageError> => {
  const read = readWords(inputs, words)
  if (!read.ok) return read
  const { positionals } = read.value
  const names = Object.entries(inputs).flatMap(([name, input]) => (input.kind === 'positional' ? [name] : []))
  const extra = positionals.slice(names.length)
  if (extra.length > 0) return err({ kind: 'unexpected-arguments', words: extra })
  const values: Record<string, InputValue> = {}
  for (const [name, input] of Object.entries(inputs)) {
    const argument = firstOf(positionals.filter((_, index) => index === names.indexOf(name)))
    const value = readInput(name, input, argument, read.value)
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
  prepare: words => {
    const input = readInputs(definition.input, words)
    if (!input.ok) return input
    return ok(async (sdk: Sdk, printing: Printing) => {
      const result = await run(sdk, input.value)
      return result.ok
        ? successEnding(definition.output, printing, result.value)
        : failureEnding(definition.output, printing, definition.exits, result.error)
    })
  },
})

const startsWith = (words: readonly string[], prefix: readonly string[]): boolean => prefix.every((word, index) => words[index] === word)

export const commandFor = <Sdk>(commands: readonly Command<Sdk>[], words: readonly string[]): Found<Command<Sdk>> =>
  firstOf(commands.filter(candidate => startsWith(words, candidate.words)).sort((left, right) => right.words.length - left.words.length))
