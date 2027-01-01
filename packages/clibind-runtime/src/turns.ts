import { type Clock, parseDuration } from '@ai-swfactory-oss/clock'

export interface Turns {
  readonly isDue: () => boolean
  readonly turn: () => Promise<void>
  readonly settled: () => Promise<void>
}

const TURN_EVERY_MS = 50

const SHORTEST_WAIT_MS = 1

export const createTurns = (clock: Clock, isNeeded: () => boolean): Turns => {
  const shortest = parseDuration(SHORTEST_WAIT_MS)
  let last = clock.monotonic()
  const turn = async (): Promise<void> => {
    if (shortest.ok && isNeeded()) await clock.wait(shortest.value)
    last = clock.monotonic()
  }
  return {
    isDue: () => clock.monotonic() - last >= TURN_EVERY_MS,
    turn,

    settled: async () => {
      await turn()
      await turn()
    },
  }
}
