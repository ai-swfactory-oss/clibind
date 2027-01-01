import { type Clock, parseDuration } from '@ai-swfactory-oss/clock'

export type Limited<T> = { readonly kind: 'ended'; readonly value: T } | { readonly kind: 'late' }

const LIMIT_MS = 5000

export const withinLimit = async <T>(clock: Clock, work: () => Promise<T>): Promise<Limited<T>> => {
  const ended = async (): Promise<Limited<T>> => ({ kind: 'ended', value: await work() })
  const limit = parseDuration(LIMIT_MS)
  if (!limit.ok) return ended()
  const timer = new AbortController()
  const late = clock.abortableWait(limit.value, { signal: timer.signal }).then((): Limited<T> => ({ kind: 'late' }))
  const first = await Promise.race([ended(), late])
  timer.abort()
  return first
}
