import type { DataValue } from '@ai-swfactory-oss/typescript-source'

type Scalar = string | number | boolean | null

export const isList = (value: DataValue): value is readonly DataValue[] => Array.isArray(value)

export const isScalar = (value: DataValue): value is Scalar => value === null || typeof value !== 'object'

const scalarText = (value: Scalar): string => (typeof value === 'string' ? JSON.stringify(value) : String(value))

export const compactJson = (value: DataValue): string => {
  if (isScalar(value)) return scalarText(value)
  if (isList(value)) return `[${value.map(compactJson).join(',')}]`
  return `{${Object.entries(value)
    .map(([key, item]) => `${JSON.stringify(key)}:${compactJson(item)}`)
    .join(',')}}`
}

const block = (open: string, items: readonly string[], close: string, indent: string): string =>
  items.length === 0 ? `${open}${close}` : `${open}\n${items.map(item => `${indent}  ${item}`).join(',\n')}\n${indent}${close}`

const indented = (value: DataValue, indent: string): string => {
  if (isScalar(value)) return scalarText(value)
  const inner = `${indent}  `
  if (isList(value))
    return block(
      '[',
      value.map(item => indented(item, inner)),
      ']',
      indent,
    )
  return block(
    '{',
    Object.entries(value).map(([key, item]) => `${JSON.stringify(key)}: ${indented(item, inner)}`),
    '}',
    indent,
  )
}

export const jsonDocument = (value: DataValue): string => `${indented(value, '')}\n`
