import { err, ok, type Result } from '@ai-swfactory-oss/fp'

import type { Found } from './found'
import { absent, given, type GivenOrAbsent, type Presence } from './presence'
import { type Mistyped, type ScalarOf, scalarOf } from './scalar'

export interface StringInput {
  readonly type: 'string'
  readonly presence: Presence<string>
}

export interface NumberInput {
  readonly type: 'number'
  readonly presence: Presence<number>
}

export type TypedInput = StringInput | NumberInput

type PresentValue<K extends string, T> = K extends 'optional' ? GivenOrAbsent<T> : T

export type TypedValueOf<I extends TypedInput> = I extends TypedInput ? PresentValue<I['presence']['kind'], ScalarOf<I['type']>> : never

export type TypedValue = string | number | GivenOrAbsent<string | number>

export interface Missing {
  readonly kind: 'missing'
}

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

export const typedValueOf = ({ type, presence }: TypedInput, text: Found<string>): Result<TypedValue, Missing | Mistyped> => {
  if (text.kind === 'not-found') return leftOut(presence)
  const value = scalarOf(type, text.value)
  if (!value.ok) return value
  return ok(presence.kind === 'optional' ? given(value.value) : value.value)
}

export const isTypedValue = ({ type, presence }: TypedInput, value: TypedValue | boolean): boolean => {
  if (presence.kind !== 'optional') return typeof value === type
  return typeof value === 'object' && (value.kind === 'absent' || typeof value.value === type)
}
