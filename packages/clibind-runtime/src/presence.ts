export type Presence<T> = { readonly kind: 'required' } | { readonly kind: 'defaulted'; readonly value: T } | { readonly kind: 'optional' }

export interface Given<T> {
  readonly kind: 'given'
  readonly value: T
}

export interface Absent {
  readonly kind: 'absent'
}

export type GivenOrAbsent<T> = Given<T> | Absent

export const given = <T>(value: T): Given<T> => ({ kind: 'given', value })

export const absent = (): Absent => ({ kind: 'absent' })
