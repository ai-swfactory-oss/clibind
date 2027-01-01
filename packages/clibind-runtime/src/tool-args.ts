import { err, ok, type Result } from '@ai-swfactory-oss/fp'

import type { InputData } from './cli-data'
import { isTypedList, isTypedValue } from './is-typed-value'
import type { ToolOperationData } from './tool-data'
import type { InvalidInput } from './tool-failure'
import type { TypedList, TypedValue } from './typed-value'

export type ToolInput = Readonly<Record<string, TypedValue | TypedList | boolean>>

interface Words {
  readonly options: readonly string[]
  readonly positionals: readonly string[]
}

const NO_WORDS: Words = { options: [], positionals: [] }

const invalid = (message: string): Result<never, InvalidInput> => err({ kind: 'invalid-input', message })

const isList = (value: TypedValue | TypedList | boolean): value is TypedList => Array.isArray(value)

const textsOf = (value: TypedValue | TypedList | boolean): readonly string[] => {
  if (isList(value)) return value.map(String)
  if (typeof value !== 'object') return [String(value)]
  return value.kind === 'given' ? [String(value.value)] : []
}

const wordsOf = (input: InputData, given: ToolInput): Result<Words, InvalidInput> => {
  const name = input.field.join('.')
  const value = given[name]
  if (value === undefined) return invalid(`the input ${name} is missing`)
  if (input.kind === 'switch') {
    if (typeof value !== 'boolean') return invalid(`the input ${name} is not true or false`)
    if (value) return ok({ ...NO_WORDS, options: [input.flag] })
    return ok({ ...NO_WORDS, options: input.negation.kind === 'flag' ? [input.negation.flag] : [] })
  }
  const isOfType = input.kind === 'positional' || input.kind === 'option' ? isTypedValue(input, value) : isTypedList(input, value)
  if (!isOfType) return invalid(`the input ${name} is not of its type`)
  const texts = textsOf(value)
  if (input.kind === 'option' || input.kind === 'repeated-option')
    return ok({ ...NO_WORDS, options: texts.flatMap(text => [input.flag, text]) })
  if (texts.some(text => text.startsWith('-'))) return invalid(`the input ${name} starts with a dash, so it would be read as an option`)
  return ok({ ...NO_WORDS, positionals: texts })
}

export const toolArgsOf = ({ args, input }: ToolOperationData, given: ToolInput): Result<readonly string[], InvalidInput> => {
  const options: string[] = []
  const positionals: string[] = []
  for (const item of input) {
    const words = wordsOf(item, given)
    if (!words.ok) return words
    options.push(...words.value.options)
    positionals.push(...words.value.positionals)
  }
  return ok([...args, ...options, ...positionals])
}
