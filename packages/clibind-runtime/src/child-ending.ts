import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import type { AttachedEnding } from '@ai-swfactory-oss/process'
import { z } from 'zod'

const SIGNAL_BASE = 128

const SIGNALS = [
  'SIGHUP',
  'SIGINT',
  'SIGQUIT',
  'SIGILL',
  'SIGTRAP',
  'SIGABRT',
  'SIGFPE',
  'SIGKILL',
  'SIGSEGV',
  'SIGPIPE',
  'SIGALRM',
  'SIGTERM',
  'SIGXCPU',
  'SIGXFSZ',
  'SIGVTALRM',
  'SIGPROF',
] as const

const NUMBERS: Readonly<Record<(typeof SIGNALS)[number], number>> = {
  SIGHUP: 1,
  SIGINT: 2,
  SIGQUIT: 3,
  SIGILL: 4,
  SIGTRAP: 5,
  SIGABRT: 6,
  SIGFPE: 8,
  SIGKILL: 9,
  SIGSEGV: 11,
  SIGPIPE: 13,
  SIGALRM: 14,
  SIGTERM: 15,
  SIGXCPU: 24,
  SIGXFSZ: 25,
  SIGVTALRM: 26,
  SIGPROF: 27,
}

const numberedSignal = z.enum(SIGNALS)

const attachedEnding = z.union([
  z.object({ kind: z.literal('exited'), exitCode: z.number() }),
  z.object({ kind: z.literal('signalled'), signal: z.string() }),
])

export interface NotChildEnding {
  readonly kind: 'not-child-ending'
}

export const attachedEndingOf = (value: unknown): Result<AttachedEnding, NotChildEnding> => {
  const read = attachedEnding.safeParse(value)
  return read.success ? ok(read.data) : err({ kind: 'not-child-ending' })
}

export const signalCodeOf = (signal: string, otherwise: number): number => {
  const numbered = numberedSignal.safeParse(signal)
  return numbered.success ? SIGNAL_BASE + NUMBERS[numbered.data] : otherwise
}
