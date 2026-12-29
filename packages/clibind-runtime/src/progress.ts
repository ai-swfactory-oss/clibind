import type { Terminal, WriteOutcome } from '@ai-swfactory-oss/terminal'

export type Report = (message: string) => void

export interface Progress {
  readonly report: Report
  readonly settled: () => Promise<WriteOutcome>
}

export const createProgress = (terminal: Terminal): Progress => {
  let latest: Promise<WriteOutcome> = Promise.resolve({ kind: 'written' })
  return {
    report: message => {
      latest = terminal.write('stderr', `${message}\n`)
    },
    settled: () => latest,
  }
}
