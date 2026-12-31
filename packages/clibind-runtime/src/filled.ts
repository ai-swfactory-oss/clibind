import type { Fields, FieldValue } from './operation-at'

export interface Fill {
  readonly field: readonly string[]
  readonly value: FieldValue
}

const under = (fills: readonly Fill[], name: string): readonly Fill[] =>
  fills.filter(({ field }) => field[0] === name).map(({ field, value }) => ({ field: field.slice(1), value }))

const valueOf = (fills: readonly Fill[]): FieldValue =>
  fills.filter(({ field }) => field.length === 0).reduce<FieldValue>((_, { value }) => value, fieldsOf(fills))

export const fieldsOf = (fills: readonly Fill[]): Fields =>
  Object.fromEntries([...new Set(fills.flatMap(({ field }) => field.slice(0, 1)))].map(name => [name, valueOf(under(fills, name))]))
