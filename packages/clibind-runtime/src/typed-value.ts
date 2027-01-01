import { err, mapErr, ok, type Result } from '@ai-swfactory-oss/fp'

import { choiceOf, type ChoiceType, type Unlisted } from './choice'
import type { Found } from './found'
import { absent, given, type GivenOrAbsent, type Presence } from './presence'
import { type Mistyped, type ScalarOf, scalarOf, type ScalarType } from './scalar'
import { shownWord } from './shown-word'

export interface StringInput {
  readonly type: 'string'
  readonly presence: Presence<string>
}

export interface NumberInput {
  readonly type: 'number'
  readonly presence: Presence<number>
}

export interface ChoiceInput {
  readonly type: ChoiceType
  readonly presence: Presence<string>
}

export type TypedInput = StringInput | NumberInput | ChoiceInput

export type ListPresence = { readonly kind: 'required' } | { readonly kind: 'optional' }

export type InputType = ScalarType | ChoiceType

export interface ListInput {
  readonly type: InputType
  readonly presence: ListPresence
}

export type ValueOfType<T extends InputType> = T extends ChoiceType ? T['values'][number] : T extends ScalarType ? ScalarOf<T> : never

export type PresentValue<K extends string, T> = K extends 'optional' ? GivenOrAbsent<T> : T

export type TypedValueOf<I extends TypedInput> = I extends TypedInput ? PresentValue<I['presence']['kind'], ValueOfType<I['type']>> : never

export type TypedList = readonly (string | number)[]

export type TypedValue = string | number | GivenOrAbsent<string | number>

interface Missing {
  readonly kind: 'missing'
}

type Shown<E extends Mistyped | Unlisted> = Omit<E, 'text'> & { readonly text: GivenOrAbsent<string> }

export type InputError = Missing | Shown<Mistyped> | Shown<Unlisted>

const leftOut = (presence: TypedInput['presence']): Result<TypedValue, Missing> => {
  switch (presence.kind) {
    case 'required':
      return err({ kind: 'missing' })
    case 'defaulted':
      return ok(presence.value)
    case 'optional':
      return ok(absent())
  }
}

const shown =
  (declared: readonly string[]) =>
  (error: Mistyped | Unlisted): Shown<Mistyped> | Shown<Unlisted> => ({ ...error, text: shownWord(declared, error.text) })

const valueOf = (type: InputType, text: string, declared: readonly string[]): Result<string | number, Exclude<InputError, Missing>> =>
  mapErr(shown(declared))(typeof type === 'string' ? scalarOf(type, text) : choiceOf(type, text))

export const typedValueOf = (
  { type, presence }: TypedInput,
  text: Found<string>,
  declared: readonly string[],
): Result<TypedValue, InputError> => {
  if (text.kind === 'not-found') return leftOut(presence)
  const value = valueOf(type, text.value, declared)
  if (!value.ok) return value
  return ok(presence.kind === 'optional' ? given(value.value) : value.value)
}

export const typedListOf = (
  { type, presence }: ListInput,
  texts: readonly string[],
  declared: readonly string[],
): Result<TypedList, InputError> => {
  if (texts.length === 0 && presence.kind === 'required') return err({ kind: 'missing' })
  const values: (string | number)[] = []
  for (const text of texts) {
    const value = valueOf(type, text, declared)
    if (!value.ok) return value
    values.push(value.value)
  }
  return ok(values)
}
