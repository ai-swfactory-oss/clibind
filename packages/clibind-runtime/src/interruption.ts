import type { Clock, MonotonicTime } from '@ai-swfactory-oss/clock'
import type { ExitCode, InterruptOutcome, InterruptSignal, OwnProcess } from '@ai-swfactory-oss/process'

import { EXIT_INTERRUPTED, EXIT_TERMINATED } from './ending'
import type { Found } from './found'

export type StopSignal = () => AbortSignal

interface Interrupted {
  readonly kind: 'interrupted'
  readonly signal: InterruptSignal
}

export interface Interruption {
  readonly stopSignal: StopSignal
  readonly canStop: () => boolean
  readonly listen: () => void
  readonly childStarts: () => void
  readonly canInterrupt: () => boolean
  readonly isInterrupted: () => boolean
  readonly interrupted: Promise<Interrupted>
  readonly finished: () => void
  readonly end: (exitCode: ExitCode) => Promise<void>
  readonly endBy: (signal: InterruptSignal) => Promise<void>
  readonly endAs: (signal: string, exitCode: ExitCode) => Promise<void>
  readonly endedAtOnce: Promise<void>
}

interface InterruptionPorts {
  readonly process: OwnProcess
  readonly clock: Clock
}

interface FirstSignal {
  readonly signal: InterruptSignal
  readonly at: MonotonicTime
}

type Stage = 'running' | 'interrupted' | 'finished'

const SAME_INTERRUPT_MS = 50

const EXITS: Readonly<Record<InterruptSignal, ExitCode>> = { SIGINT: EXIT_INTERRUPTED, SIGTERM: EXIT_TERMINATED }

export const createInterruption = ({ process, clock }: InterruptionPorts): Interruption => {
  const controller = new AbortController()
  let isAsked = false
  let isListening = false
  let hasChild = false
  let isEnding = false
  let stage: Stage = 'running'
  let first: Found<FirstSignal> = { kind: 'not-found' }
  let tellInterrupted: (interrupted: Interrupted) => void
  let tellEnded: () => void
  const interrupted = new Promise<Interrupted>(resolve => {
    tellInterrupted = resolve
  })
  const endedAtOnce = new Promise<void>(resolve => {
    tellEnded = resolve
  })
  const begin = (exitCode: ExitCode): boolean => {
    if (isEnding) return false
    isEnding = true
    process.setExitCode(exitCode)
    return true
  }
  const end = async (exitCode: ExitCode): Promise<void> => {
    if (begin(exitCode)) await process.end(exitCode)
  }
  const endAs = async (signal: string, exitCode: ExitCode): Promise<void> => {
    if (!begin(exitCode)) return
    await process.endBySignal(signal)
    await process.end(exitCode)
  }
  const endBy = (signal: InterruptSignal): Promise<void> => endAs(signal, EXITS[signal])
  const interrupt = (signal: InterruptSignal): void => {
    first = { kind: 'found', value: { signal, at: clock.monotonic() } }
    if (stage === 'finished') return
    stage = 'interrupted'
    controller.abort()
    tellInterrupted({ kind: 'interrupted', signal })
  }
  const heed = async (waiting: Promise<InterruptOutcome>): Promise<void> => {
    const outcome = await waiting
    if (outcome.kind === 'receive-failed' || isEnding) return
    if (first.kind === 'found' && outcome.signal === 'SIGINT' && clock.monotonic() - first.value.at >= SAME_INTERRUPT_MS) {
      await endBy(first.value.signal)
      tellEnded()
      return
    }
    const next = process.receiveInterrupt()
    const isOfChild = hasChild && outcome.signal === 'SIGINT'
    if (first.kind === 'not-found' && !isOfChild) interrupt(outcome.signal)
    await heed(next)
  }
  const listen = (): void => {
    if (isListening) return
    isListening = true
    void heed(process.receiveInterrupt())
  }
  return {
    stopSignal: () => {
      isAsked = true
      return controller.signal
    },
    canStop: () => isAsked,
    listen,
    childStarts: () => {
      hasChild = true
      listen()
    },
    canInterrupt: () => isListening && stage === 'running',
    isInterrupted: () => stage === 'interrupted',
    interrupted,
    finished: () => {
      hasChild = false
      if (stage === 'running') stage = 'finished'
    },
    end,
    endBy,
    endAs,
    endedAtOnce,
  }
}
