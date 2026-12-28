export type FailureCode = number & { readonly __brand: 'FailureCode' }

export type CheckedFailureCode =
  | { readonly kind: 'failure-code'; readonly failureCode: FailureCode }
  | { readonly kind: 'invalid-failure-code'; readonly value: number }

const LOWEST = 1

const HIGHEST = 125

const isFailureCode = (value: number): value is FailureCode => Number.isInteger(value) && value >= LOWEST && value <= HIGHEST

export const failureCodeOf = (value: number): CheckedFailureCode =>
  isFailureCode(value) ? { kind: 'failure-code', failureCode: value } : { kind: 'invalid-failure-code', value }
