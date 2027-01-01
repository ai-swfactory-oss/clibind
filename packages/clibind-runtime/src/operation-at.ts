import type { Found } from './found'
import type { DataValue } from './json-tree'
import type { ContentValue } from './stdin'
import type { TypedValue } from './typed-value'

export interface Fields {
  readonly [name: string]: FieldValue
}

export type FieldValue = DataValue | TypedValue | ContentValue | Fields

export type Operation<R> = (...args: readonly FieldValue[]) => R

export interface SdkGroup<R> {
  readonly [name: string]: Operation<R> | SdkGroup<R>
}

export const operationAt = <R>(group: SdkGroup<R>, path: readonly string[]): Found<Operation<R>> => {
  const [name, ...rest] = path
  if (name === undefined) return { kind: 'not-found' }
  const member = group[name]
  if (member === undefined) return { kind: 'not-found' }
  if (typeof member !== 'function') return operationAt(member, rest)
  return rest.length === 0 ? { kind: 'found', value: (...args) => member.call(group, ...args) } : { kind: 'not-found' }
}
