import { err, ok, type Result } from '@ai-swfactory-oss/fp'

export type ScalarType = 'string' | 'number'

export type ScalarOf<T extends ScalarType> = T extends 'number' ? number : string

export interface Mistyped {
  readonly kind: 'mistyped'
  readonly type: ScalarType
  readonly text: string
}

export const END_OF_OPTIONS = '--'

export const scalarOf = (type: ScalarType, text: string): Result<string | number, Mistyped> => {
  if (type === 'string') return ok(text)
  const value = Number(text)
  return text.trim() !== '' && Number.isFinite(value) ? ok(value) : err({ kind: 'mistyped', type, text })
}
