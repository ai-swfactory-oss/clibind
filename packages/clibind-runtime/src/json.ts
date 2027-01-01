import { fromThrowing, type Result } from '@ai-swfactory-oss/fp'

import type { DataValue } from './json-tree'

export type JsonValue = string | number | boolean | null | JsonValue[] | { [name: string]: JsonValue }

export interface NotJson {
  readonly kind: 'not-json'
}

const parsed: (text: string) => JsonValue = JSON.parse

const notJson = (): NotJson => ({ kind: 'not-json' })

export const jsonLine = (value: unknown): Result<string, NotJson> =>
  fromThrowing(() => `${JSON.stringify([value]).slice(1, -1)}\n`, notJson)

export const jsonDocument = (value: unknown): Result<string, NotJson> => fromThrowing(() => `${JSON.stringify(value, null, 2)}\n`, notJson)

export const jsonIn = (text: string): Result<JsonValue, NotJson> => fromThrowing(() => parsed(text), notJson)

export const jsonValue = (value: unknown): Result<DataValue, NotJson> => {
  const line = jsonLine(value)
  return line.ok ? jsonIn(line.value) : line
}
