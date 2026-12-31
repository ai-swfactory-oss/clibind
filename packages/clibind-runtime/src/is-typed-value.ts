import type { InputType, TypedInput, TypedValue } from './typed-value'

const isOfType = (type: InputType, value: TypedValue | boolean): boolean =>
  typeof type === 'string' ? typeof value === type : typeof value === 'string' && type.values.includes(value)

export const isTypedValue = ({ type, presence }: TypedInput, value: TypedValue | boolean): boolean => {
  if (presence.kind !== 'optional') return isOfType(type, value)
  return typeof value === 'object' && (value.kind === 'absent' || isOfType(type, value.value))
}
