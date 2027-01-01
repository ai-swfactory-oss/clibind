import { z } from 'zod'

import type { DataValue } from './json-tree'
import type { Presence } from './presence'
import { checked, type Read, zodIssues } from './read-issues'
import type { PathOrStdinInput, StdinFormat } from './stdin-input'
import type { Negation } from './switch-flags'
import type { InputType, ListInput, ListPresence, TypedInput } from './typed-value'

interface Placed {
  readonly description: string
  readonly name: string
  readonly flag: string
  readonly aliases: readonly string[]
  readonly position: number
  readonly env: readonly string[]
  readonly hidden: boolean
}

interface TypedField extends Placed {
  readonly kind: 'typed'
  readonly input: TypedInput
}

interface ListField extends Placed {
  readonly kind: 'list'
  readonly input: ListInput
}

interface PathOrStdinField extends Placed {
  readonly kind: 'path-or-stdin'
  readonly input: PathOrStdinInput
  readonly isList: boolean
}

interface SwitchField extends Placed {
  readonly kind: 'switch'
  readonly default: boolean
  readonly negation: Negation
}

interface ConstantField {
  readonly kind: 'constant'
  readonly value: DataValue
}

export interface StdinField {
  readonly kind: 'stdin'
  readonly format: StdinFormat
  readonly description: string
}

export type PlacedField = TypedField | ListField | PathOrStdinField | SwitchField

export type Field = PlacedField | StdinField | ConstantField

const FLAG = /^--?[A-Za-z0-9][-A-Za-z0-9]*$/

const ENV = /^[A-Za-z_][A-Za-z0-9_]*$/

const text = z.string().min(1)

export const flag = z.string().regex(FLAG)

const variable = z.string().regex(ENV)

const variables = z.union(
  [
    variable.transform((name): readonly string[] => [name]),
    z
      .array(variable)
      .min(1)
      .refine(names => new Set(names).size === names.length, 'Each variable is named once'),
  ],
  'This is not the name of an environment variable, nor a list of names',
)

const placed = {
  description: text,
  name: text.default(''),
  flag: flag.default(''),
  aliases: z.array(flag).default([]),
  position: z.int().min(1).default(0),
  env: variables.default([]),
  hidden: z.boolean().default(false),
}

const word = z.strictObject({})

const words = z
  .record(text, word)
  .transform(values => Object.keys(values))
  .refine(values => values.length > 0, 'A choice needs at least one word')

const presenceOf = <T>(value: T | undefined): Presence<T> => (value === undefined ? { kind: 'required' } : { kind: 'defaulted', value })

const requiredWhenHidden = 'An input that is required cannot be hidden'

const isShown = (field: TypedField | ListField | PathOrStdinField): boolean => !field.hidden || field.input.presence.kind !== 'required'

const isListed = ({ input: { type, presence } }: TypedField): boolean =>
  presence.kind !== 'defaulted' || typeof type === 'string' || type.values.some(value => value === presence.value)

const readable = {
  ...placed,
  stdin: z
    .strictObject({})
    .transform(() => true)
    .default(false),
}

interface Readable {
  readonly env: readonly string[]
  readonly stdin: boolean
}

const hasNoVariable = ({ env, stdin }: Readable): boolean => !stdin || env.length === 0

const noVariable = 'An input that can read stdin is not read from the environment'

const pathOrStdin = (place: Placed, presence: ListPresence, isList: boolean): PathOrStdinField => ({
  ...place,
  kind: 'path-or-stdin',
  input: { type: { kind: 'path-or-stdin' }, presence },
  isList,
})

const stringField = z
  .strictObject({ ...readable, default: z.string().optional() })
  .refine(hasNoVariable, noVariable)
  .refine(field => !field.stdin || field.default === undefined, 'An input that can read stdin has no default')
  .transform(({ default: value, stdin, ...rest }): TypedField | PathOrStdinField =>
    stdin
      ? pathOrStdin(rest, { kind: 'required' }, false)
      : { ...rest, kind: 'typed', input: { type: 'string', presence: presenceOf(value) } },
  )
  .refine(isShown, requiredWhenHidden)

const numberField = z
  .strictObject({ ...placed, default: z.number().optional() })
  .transform(
    ({ default: value, ...rest }): TypedField => ({ ...rest, kind: 'typed', input: { type: 'number', presence: presenceOf(value) } }),
  )
  .refine(isShown, requiredWhenHidden)

const choiceField = z
  .strictObject({ ...placed, values: words, default: z.string().optional() })
  .transform(
    ({ default: value, values, ...rest }): TypedField => ({
      ...rest,
      kind: 'typed',
      input: { type: { kind: 'choice', values }, presence: presenceOf(value) },
    }),
  )
  .refine(isShown, requiredWhenHidden)
  .refine(isListed, 'The default is not one of the values')

const optionalString = z
  .strictObject(readable)
  .refine(hasNoVariable, noVariable)
  .transform(({ stdin, ...rest }): TypedField | PathOrStdinField =>
    stdin
      ? pathOrStdin(rest, { kind: 'optional' }, false)
      : { ...rest, kind: 'typed', input: { type: 'string', presence: { kind: 'optional' } } },
  )

const optionalNumber = z
  .strictObject(placed)
  .transform((rest): TypedField => ({ ...rest, kind: 'typed', input: { type: 'number', presence: { kind: 'optional' } } }))

const optionalChoice = z.strictObject({ ...placed, values: words }).transform(
  ({ values, ...rest }): TypedField => ({
    ...rest,
    kind: 'typed',
    input: { type: { kind: 'choice', values }, presence: { kind: 'optional' } },
  }),
)

const listed = { ...placed, required: z.boolean().default(false) }

interface ReadList extends Placed {
  readonly required: boolean
}

const listFieldOf = (type: InputType, { required, ...rest }: ReadList): ListField => ({
  ...rest,
  kind: 'list',
  input: { type, presence: { kind: required ? 'required' : 'optional' } },
})

const stringsField = z
  .strictObject({ ...listed, ...readable })
  .refine(hasNoVariable, noVariable)
  .transform(({ stdin, ...list }): ListField | PathOrStdinField => {
    const field = listFieldOf('string', list)
    return stdin ? pathOrStdin(field, field.input.presence, true) : field
  })
  .refine(isShown, requiredWhenHidden)

const numbersField = z
  .strictObject(listed)
  .transform((list): ListField => listFieldOf('number', list))
  .refine(isShown, requiredWhenHidden)

const choicesField = z
  .strictObject({ ...listed, values: words })
  .transform(({ values, ...list }): ListField => listFieldOf({ kind: 'choice', values }, list))
  .refine(isShown, requiredWhenHidden)

const switchField = z
  .strictObject({ ...placed, default: z.boolean().default(false), negation: flag.optional() })
  .refine(field => !field.default || field.negation !== undefined, 'A switch that is on by default needs a negation to turn it off')
  .transform(
    ({ negation, ...rest }): SwitchField => ({
      ...rest,
      kind: 'switch',
      negation: negation === undefined ? { kind: 'none' } : { kind: 'flag', flag: negation },
    }),
  )

const constant = z.strictObject({ value: z.json() }).transform(({ value }): ConstantField => ({ kind: 'constant', value }))

const constantWord = words
  .refine(values => values.length === 1, 'A constant has one word')
  .transform((values): ConstantField => ({ kind: 'constant', value: values.join('') }))

const stdinField = (format: StdinFormat) =>
  z.strictObject({ description: text }).transform(({ description }): StdinField => ({ kind: 'stdin', format, description }))

const fieldSchema = z
  .strictObject({
    string: stringField.optional(),
    number: numberField.optional(),
    choice: choiceField.optional(),
    strings: stringsField.optional(),
    numbers: numbersField.optional(),
    choices: choicesField.optional(),
    switch: switchField.optional(),
    'optional-string': optionalString.optional(),
    'optional-number': optionalNumber.optional(),
    'optional-choice': optionalChoice.optional(),
    constant: constant.optional(),
    'constant-word': constantWord.optional(),
    'stdin-text': stdinField('text').optional(),
    'stdin-json': stdinField('json').optional(),
  })
  .transform((kinds): readonly Field[] => Object.values(kinds))

export const readField = (path: readonly string[], value: DataValue): Read<Field> => {
  const read = fieldSchema.safeParse(value)
  if (!read.success) return { items: [], issues: zodIssues(path, read.error) }
  return { items: read.data, issues: checked(path, [[read.data.length !== 1, 'An input has one type']]) }
}
