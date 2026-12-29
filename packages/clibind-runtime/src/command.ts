import { err, mapErr, ok, type Result } from '@ai-swfactory-oss/fp'

import { type CommandFailure, type Ending, failureEnding, type FailureExit, type OutputFormOf, successEnding } from './ending'
import { firstOf, type Found, lastOf } from './found'
import { END_OF_OPTIONS, type Mistyped, type ScalarOf, scalarOf, type ScalarType } from './scalar'
import type { CommandUsageError } from './usage'

export interface PositionalInput {
  readonly kind: 'positional'
  readonly type: ScalarType
}

export interface OptionInput {
  readonly kind: 'option'
  readonly flag: string
  readonly type: ScalarType
}

export interface SwitchInput {
  readonly kind: 'switch'
  readonly flag: string
}

export type CommandInput = PositionalInput | OptionInput | SwitchInput

export type CommandInputs = Readonly<Record<string, CommandInput>>

export type InputValueOf<A extends CommandInput> = A extends { readonly type: infer T extends ScalarType } ? ScalarOf<T> : boolean

export type InputValues<I extends CommandInputs> = { readonly [K in keyof I]: InputValueOf<I[K]> }

export interface CommandDefinition<I extends CommandInputs, T, F extends CommandFailure> {
  readonly words: readonly string[]
  readonly input: I
  readonly output: OutputFormOf<T>
  readonly exits: readonly FailureExit<F['kind']>[]
}

export type CommandCall<Sdk> = (sdk: Sdk) => Promise<Ending>

export interface Command<Sdk> {
  readonly words: readonly string[]
  readonly prepare: (words: readonly string[]) => Result<CommandCall<Sdk>, CommandUsageError>
}

export type DefineCommand<Sdk> = <const I extends CommandInputs, T, F extends CommandFailure>(
  definition: CommandDefinition<I, T, F>,
  run: (sdk: Sdk, input: InputValues<I>) => Promise<Result<T, F>>,
) => Command<Sdk>

type InputValue = string | number | boolean

type Pending = { readonly kind: 'none' } | { readonly kind: 'option'; readonly flag: string }

interface GivenOption {
  readonly flag: string
  readonly text: string
}

interface ReadWords {
  readonly positionals: readonly string[]
  readonly options: readonly GivenOption[]
  readonly switches: ReadonlySet<string>
}

const isInputValues = <I extends CommandInputs>(inputs: I, values: Readonly<Record<string, InputValue>>): values is InputValues<I> =>
  Object.entries(inputs).every(([name, input]) => typeof values[name] === (input.kind === 'switch' ? 'boolean' : input.type))

const flagsOf = (inputs: CommandInputs, kind: 'option' | 'switch'): ReadonlySet<string> =>
  new Set(Object.values(inputs).flatMap(input => (input.kind !== 'positional' && input.kind === kind ? [input.flag] : [])))

const readWords = (inputs: CommandInputs, words: readonly string[]): Result<ReadWords, CommandUsageError> => {
  const optionFlags = flagsOf(inputs, 'option')
  const switchFlags = flagsOf(inputs, 'switch')
  const positionals: string[] = []
  const options: GivenOption[] = []
  const switches = new Set<string>()
  let pending: Pending = { kind: 'none' }
  let open = true
  for (const word of words) {
    if (pending.kind === 'option') {
      options.push({ flag: pending.flag, text: word })
      pending = { kind: 'none' }
    } else if (!open) positionals.push(word)
    else if (optionFlags.has(word)) pending = { kind: 'option', flag: word }
    else if (switchFlags.has(word)) switches.add(word)
    else if (word === END_OF_OPTIONS) open = false
    else if (word.startsWith('-')) return err({ kind: 'unknown-option', flag: word })
    else positionals.push(word)
  }
  return pending.kind === 'none' ? ok({ positionals, options, switches }) : err({ kind: 'option-without-value', flag: pending.flag })
}

const readArgument = (name: string, type: ScalarType, given: Found<string>): Result<InputValue, CommandUsageError> => {
  if (given.kind === 'not-found') return err({ kind: 'missing-argument', name })
  return mapErr(({ text }: Mistyped): CommandUsageError => ({ kind: 'mistyped-argument', name, type, text }))(scalarOf(type, given.value))
}

const readOption = (flag: string, type: ScalarType, options: readonly GivenOption[]): Result<InputValue, CommandUsageError> => {
  const given = lastOf(options.filter(option => option.flag === flag))
  if (given.kind === 'not-found') return err({ kind: 'missing-option', flag })
  return mapErr(({ text }: Mistyped): CommandUsageError => ({ kind: 'mistyped-option', flag, type, text }))(
    scalarOf(type, given.value.text),
  )
}

const readInput = (name: string, input: CommandInput, argument: Found<string>, read: ReadWords): Result<InputValue, CommandUsageError> => {
  switch (input.kind) {
    case 'positional':
      return readArgument(name, input.type, argument)
    case 'option':
      return readOption(input.flag, input.type, read.options)
    case 'switch':
      return ok(read.switches.has(input.flag))
  }
}

const readInputs = <I extends CommandInputs>(inputs: I, words: readonly string[]): Result<InputValues<I>, CommandUsageError> => {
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

export const command = <Sdk, const I extends CommandInputs, T, F extends CommandFailure>(
  definition: CommandDefinition<I, T, F>,
  run: (sdk: Sdk, input: InputValues<I>) => Promise<Result<T, F>>,
): Command<Sdk> => ({
  words: definition.words,
  prepare: words => {
    const input = readInputs(definition.input, words)
    if (!input.ok) return input
    return ok(async (sdk: Sdk) => {
      const result = await run(sdk, input.value)
      return result.ok ? successEnding(definition.output, result.value) : failureEnding(definition.output, definition.exits, result.error)
    })
  },
})

const startsWith = (words: readonly string[], prefix: readonly string[]): boolean => prefix.every((word, index) => words[index] === word)

export const commandFor = <Sdk>(commands: readonly Command<Sdk>[], words: readonly string[]): Found<Command<Sdk>> =>
  firstOf(commands.filter(candidate => startsWith(words, candidate.words)).sort((left, right) => right.words.length - left.words.length))
