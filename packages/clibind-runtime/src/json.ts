import { fromThrowing, type Result } from '@ai-swfactory-oss/fp'
import { z } from 'zod'

import type { DataValue } from './json-tree'

export type JsonValue = string | number | boolean | null | JsonValue[] | { [name: string]: JsonValue }

export interface NotJson {
  readonly kind: 'not-json'
}

const jsonSchema = z.json()

const notJson = (): NotJson => ({ kind: 'not-json' })

export const jsonLine = (value: unknown): Result<string, NotJson> =>
  fromThrowing(() => `${JSON.stringify([value]).slice(1, -1)}\n`, notJson)

export const jsonDocument = (value: unknown): Result<string, NotJson> => fromThrowing(() => `${JSON.stringify(value, null, 2)}\n`, notJson)

export const jsonIn = (text: string): Result<JsonValue, NotJson> => fromThrowing(() => jsonSchema.parse(JSON.parse(text)), notJson)

export const jsonValue = (value: unknown): Result<DataValue, NotJson> => {
  const line = jsonLine(value)
  return line.ok ? fromThrowing(() => jsonSchema.parse(JSON.parse(line.value)), notJson) : line
}
