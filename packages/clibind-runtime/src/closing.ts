import type { Clock } from '@ai-swfactory-oss/clock'
import { fromPromise } from '@ai-swfactory-oss/fp'
import type { ExitCode } from '@ai-swfactory-oss/process'

import type { CommandFailure } from './ending'
import { withinLimit } from './limit'

export type Closed = { readonly kind: 'closed' } | { readonly kind: 'close-failed'; readonly failure: CommandFailure }

export type CloseSdk<Sdk> = (sdk: Sdk) => Promise<Closed>

type SdkEnd = { readonly kind: 'closed' } | { readonly kind: 'close-failed'; readonly failure: CommandFailure; readonly exitCode: ExitCode }

export interface Closing<Sdk> {
  readonly opened: (sdk: Sdk, defectExit: ExitCode) => void
  readonly close: () => Promise<SdkEnd>
}

const LATE: Closed = {
  kind: 'close-failed',
  failure: { kind: 'close-timed-out', message: 'the sdk did not close within 5 seconds' },
}

const DEFECT: Closed = {
  kind: 'close-failed',
  failure: { kind: 'defect', message: 'the sdk stopped on an unexpected error while it closed' },
}

const NOTHING_OPEN: SdkEnd = { kind: 'closed' }

const answered = async <Sdk>(closeSdk: CloseSdk<Sdk>, sdk: Sdk): Promise<Closed> => {
  const closed = await fromPromise(closeSdk(sdk), () => DEFECT)
  return closed.ok ? closed.value : closed.error
}

export const createClosing = <Sdk>(clock: Clock, closeSdk: CloseSdk<Sdk>): Closing<Sdk> => {
  let close = (): Promise<SdkEnd> => Promise.resolve(NOTHING_OPEN)
  return {
    opened: (sdk, defectExit) => {
      close = async () => {
        close = () => Promise.resolve(NOTHING_OPEN)
        const answer = await withinLimit(clock, () => answered(closeSdk, sdk))
        const closed = answer.kind === 'ended' ? answer.value : LATE
        return closed.kind === 'closed' ? closed : { ...closed, exitCode: defectExit }
      }
    },
    close: () => close(),
  }
}
