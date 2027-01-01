import type { InputType, ListInput, TypedInput, TypedList, TypedValue } from './typed-value'

type AnyValue = TypedValue | TypedList | boolean

const isList = (value: AnyValue): value is TypedList => Array.isArray(value)

const isOfType = (type: InputType, value: AnyValue): boolean =>
  typeof type === 'string' ? typeof value === type : typeof value === 'string' && type.values.includes(value)

export const isTypedValue = ({ type, presence }: TypedInput, value: AnyValue): boolean => {
  if (presence.kind !== 'optional') return isOfType(type, value)
  return typeof value === 'object' && !isList(value) && (value.kind === 'absent' || isOfType(type, value.value))
}

export const isTypedList = ({ type, presence }: ListInput, value: AnyValue): boolean =>
  isList(value) && (presence.kind === 'optional' || value.length > 0) && value.every(item => isOfType(type, item))
