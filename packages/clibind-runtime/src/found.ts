export type Found<T> = { readonly kind: 'found'; readonly value: T } | { readonly kind: 'not-found' }

export const lastOf = <T>(items: readonly T[]): Found<T> =>
  items.reduce<Found<T>>((_, value) => ({ kind: 'found', value }), { kind: 'not-found' })

export const firstOf = <T>(items: readonly T[]): Found<T> => lastOf(items.slice(0, 1))
