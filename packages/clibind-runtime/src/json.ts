import { fromThrowing, type Result } from '@ai-swfactory-oss/fp'

export interface NotJson {
  readonly kind: 'not-json'
}

const notJson = (): NotJson => ({ kind: 'not-json' })

export const jsonLine = (value: unknown): Result<string, NotJson> =>
  fromThrowing(() => `${JSON.stringify([value]).slice(1, -1)}\n`, notJson)

export const jsonDocument = (value: unknown): Result<string, NotJson> => fromThrowing(() => `${JSON.stringify(value, null, 2)}\n`, notJson)
