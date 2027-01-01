import { type Clock, parseDuration } from '@ai-swfactory-oss/clock'

export interface Turns {
  readonly isDue: () => boolean
  readonly isDueAtItem: () => boolean
  readonly turn: () => Promise<void>
  readonly settled: () => Promise<void>
}

const TURN_EVERY_MS = 50

const SHORTEST_WAIT_MS = 1

const QUICK_ITEM_MS = 1

const UNREAD_ITEMS = 8

export const createTurns = (clock: Clock, isNeeded: () => boolean): Turns => {
  const shortest = parseDuration(SHORTEST_WAIT_MS)
  let last = clock.monotonic()
  let read = last
  let unread = 0
  const turn = async (): Promise<void> => {
    if (shortest.ok && isNeeded()) await clock.wait(shortest.value)
    last = clock.monotonic()
  }
  return {
    isDue: () => clock.monotonic() - last >= TURN_EVERY_MS,

    isDueAtItem: () => {
      if (unread > 0) {
        unread -= 1
        return false
      }
      const now = clock.monotonic()
      unread = now - read < QUICK_ITEM_MS ? UNREAD_ITEMS : 0
      read = now
      return now - last >= TURN_EVERY_MS
    },
    turn,

    settled: async () => {
      await turn()
      await turn()
    },
  }
}
