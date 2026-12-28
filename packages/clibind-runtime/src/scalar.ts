export type ScalarType = 'string' | 'number'

export type ScalarOf<T extends ScalarType> = T extends 'number' ? number : string

export const END_OF_OPTIONS = '--'

export const scalarOf = (type: ScalarType, text: string): string | number | undefined => {
  if (type === 'string') return text
  const value = Number(text)
  return text.trim() !== '' && Number.isFinite(value) ? value : undefined
}
