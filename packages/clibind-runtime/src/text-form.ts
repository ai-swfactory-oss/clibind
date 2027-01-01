import { err, ok, type Result } from '@ai-swfactory-oss/fp'

import { type DataValue, isList, isObject } from './json-tree'

export type LinePart = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'field'; readonly field: readonly string[] }

export interface TextForm {
  readonly kind: 'text'
  readonly each: readonly string[]
  readonly line: readonly LinePart[]
}

export interface NotText {
  readonly kind: 'not-text'
}

const NOT_TEXT: NotText = { kind: 'not-text' }

const memberOf = (value: DataValue, name: string): Result<DataValue, NotText> => {
  const member = isObject(value) && Object.hasOwn(value, name) ? value[name] : undefined
  return member === undefined ? err(NOT_TEXT) : ok(member)
}

const valueAt = (value: DataValue, path: readonly string[]): Result<DataValue, NotText> =>
  path.reduce<Result<DataValue, NotText>>((found, name) => (found.ok ? memberOf(found.value, name) : found), ok(value))

const itemsAt = (value: DataValue, each: readonly string[]): Result<readonly DataValue[], NotText> => {
  const found = valueAt(value, each)
  if (!found.ok) return found
  if (isList(found.value)) return ok(found.value)
  return each.length === 0 ? ok([found.value]) : err(NOT_TEXT)
}

export const fieldText = (value: DataValue, field: readonly string[]): Result<string, NotText> => {
  const found = valueAt(value, field)
  if (!found.ok) return found
  return typeof found.value === 'object' ? err(NOT_TEXT) : ok(String(found.value))
}

const partText = (part: LinePart, item: DataValue): Result<string, NotText> =>
  part.kind === 'text' ? ok(part.text) : fieldText(item, part.field)

export const textOf = ({ each, line }: TextForm, value: DataValue): Result<string, NotText> => {
  const items = itemsAt(value, each)
  if (!items.ok) return items
  const lines: string[] = []
  for (const item of items.value) {
    for (const part of line) {
      const text = partText(part, item)
      if (!text.ok) return text
      lines.push(text.value)
    }
    lines.push('\n')
  }
  return ok(lines.join(''))
}
