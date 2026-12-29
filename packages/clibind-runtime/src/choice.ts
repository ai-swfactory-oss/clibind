import { err, ok, type Result } from '@ai-swfactory-oss/fp'

export interface ChoiceType {
  readonly kind: 'choice'
  readonly values: readonly string[]
}

export interface Unlisted {
  readonly kind: 'unlisted'
  readonly values: readonly string[]
  readonly text: string
}

export const choiceOf = ({ values }: ChoiceType, text: string): Result<string, Unlisted> =>
  values.includes(text) ? ok(text) : err({ kind: 'unlisted', values, text })
