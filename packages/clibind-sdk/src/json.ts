export type DataValue = string | number | boolean | null | readonly DataValue[] | { readonly [key: string]: DataValue }

type Scalar = string | number | boolean | null

const isList = (value: DataValue): value is readonly DataValue[] => Array.isArray(value)

const isScalar = (value: DataValue): value is Scalar => value === null || typeof value !== 'object'

const scalarText = (value: Scalar): string => (typeof value === 'string' ? JSON.stringify(value) : String(value))

export const compactJson = (value: DataValue): string => {
  if (isScalar(value)) return scalarText(value)
  if (isList(value)) return `[${value.map(compactJson).join(',')}]`
  return `{${Object.entries(value)
    .map(([key, item]) => `${JSON.stringify(key)}:${compactJson(item)}`)
    .join(',')}}`
}
