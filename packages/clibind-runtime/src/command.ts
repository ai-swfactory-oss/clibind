import { err, ok, type Result } from '@ai-swfactory-oss/fp'

import { type CommandFailure, type Ending, failureEnding, type OutputForm, successEnding } from './ending'
import type { CheckedFailureCode } from './failure-code'
import { END_OF_OPTIONS, type ScalarOf, scalarOf, type ScalarType } from './scalar'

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

export type OutputFormOf<T> = unknown extends T ? OutputForm : [T] extends [readonly string[]] ? OutputForm : Exclude<OutputForm, 'lines'>

export type ExitsOf<F extends CommandFailure> = Readonly<Partial<Record<F['kind'], CheckedFailureCode>>>

export interface CommandDefinition<Sdk, I extends CommandInputs, T, F extends CommandFailure> {
  readonly words: readonly string[]
  readonly input: I
  readonly run: (sdk: Sdk, input: InputValues<I>) => Promise<Result<T, F>>
  readonly output: OutputFormOf<T>
  readonly exits: ExitsOf<F>
}

export type CommandCall<Sdk> = (sdk: Sdk) => Promise<Ending>

export interface Command<Sdk> {
  readonly words: readonly string[]
  readonly prepare: (words: readonly string[]) => Result<CommandCall<Sdk>, string>
}

export type DefineCommand<Sdk> = <const I extends CommandInputs, T, F extends CommandFailure>(
  definition: CommandDefinition<Sdk, I, T, F>,
) => Command<Sdk>

interface ReadWords {
  readonly positionals: readonly string[]
  readonly options: ReadonlyMap<string, string>
  readonly switches: ReadonlySet<string>
}

const isInputValues = <I extends CommandInputs>(inputs: I, values: Readonly<Record<string, unknown>>): values is InputValues<I> =>
  Object.entries(inputs).every(([name, input]) => typeof values[name] === (input.kind === 'switch' ? 'boolean' : input.type))

const readWords = (inputs: CommandInputs, words: readonly string[]): Result<ReadWords, string> => {
  const flags = new Map<string, 'option' | 'switch'>()
  for (const input of Object.values(inputs)) if (input.kind !== 'positional') flags.set(input.flag, input.kind)
  const positionals: string[] = []
  const options = new Map<string, string>()
  const switches = new Set<string>()
  let pending: string | undefined
  let open = true
  for (const word of words) {
    const kind = open ? flags.get(word) : undefined
    if (pending !== undefined) {
      options.set(pending, word)
      pending = undefined
    } else if (kind === 'option') pending = word
    else if (kind === 'switch') switches.add(word)
    else if (open && word === END_OF_OPTIONS) open = false
    else if (open && word.startsWith('-')) return err(`the option ${word} is unknown`)
    else positionals.push(word)
  }
  return pending === undefined ? ok({ positionals, options, switches }) : err(`the option ${pending} needs a value`)
}

const readScalar = (label: string, type: ScalarType, text: string | undefined): Result<string | number, string> => {
  if (text === undefined) return err(`${label} is missing`)
  const value = scalarOf(type, text)
  return value === undefined ? err(`${label} takes a ${type}, not '${text}'`) : ok(value)
}

const readInput = (
  name: string,
  input: CommandInput,
  positional: string | undefined,
  read: ReadWords,
): Result<string | number | boolean, string> => {
  switch (input.kind) {
    case 'positional':
      return readScalar(`the argument <${name}>`, input.type, positional)
    case 'option':
      return readScalar(`the option ${input.flag}`, input.type, read.options.get(input.flag))
    case 'switch':
      return ok(read.switches.has(input.flag))
  }
}

const readInputs = <I extends CommandInputs>(inputs: I, words: readonly string[]): Result<InputValues<I>, string> => {
  const read = readWords(inputs, words)
  if (!read.ok) return read
  const names = Object.entries(inputs).flatMap(([name, input]) => (input.kind === 'positional' ? [name] : []))
  const extra = read.value.positionals.slice(names.length)
  if (extra.length > 0) return err(`the argument '${extra.join(' ')}' is unexpected`)
  const values: Record<string, unknown> = {}
  for (const [name, input] of Object.entries(inputs)) {
    const value = readInput(name, input, read.value.positionals[names.indexOf(name)], read.value)
    if (!value.ok) return value
    values[name] = value.value
  }
  return isInputValues(inputs, values) ? ok(values) : err('the input could not be read')
}

export const command = <Sdk, const I extends CommandInputs, T, F extends CommandFailure>(
  definition: CommandDefinition<Sdk, I, T, F>,
): Command<Sdk> => ({
  words: definition.words,
  prepare: words => {
    const input = readInputs(definition.input, words)
    if (!input.ok) return input
    return ok(async (sdk: Sdk) => {
      const result = await definition.run(sdk, input.value)
      return result.ok
        ? successEnding(definition.output, result.value)
        : failureEnding(definition.output, new Map(Object.entries<CheckedFailureCode | undefined>(definition.exits)), result.error)
    })
  },
})

const startsWith = (words: readonly string[], prefix: readonly string[]): boolean => prefix.every((word, index) => words[index] === word)

export const commandFor = <Sdk>(commands: readonly Command<Sdk>[], words: readonly string[]): Command<Sdk> | undefined =>
  commands
    .filter(candidate => startsWith(words, candidate.words))
    .reduce<
      Command<Sdk> | undefined
    >((longest, candidate) => (longest === undefined || candidate.words.length > longest.words.length ? candidate : longest), undefined)
