import type { Terminal, TerminalStream, WriteOutcome } from '@ai-swfactory-oss/terminal'

import type { Turns } from './turns'

export type PrintOutcome = WriteOutcome | { readonly kind: 'interrupted' }

export interface Printer {
  readonly print: (stream: TerminalStream, text: string) => Promise<PrintOutcome>
}

const PIECE_LENGTH = 16_384

const WIDEST_UNIT = 0xff_ff

const pieceEnd = (text: string, start: number): number => {
  const end = start + PIECE_LENGTH
  return (text.codePointAt(end - 1) ?? 0) > WIDEST_UNIT ? end + 1 : end
}

export const createPrinter = (terminal: Terminal, turns: Turns, isInterrupted: () => boolean): Printer => {
  const printPieces = async (stream: TerminalStream, text: string): Promise<PrintOutcome> => {
    let start = 0
    while (start < text.length) {
      if (turns.isDue()) await turns.turn()
      if (isInterrupted()) return { kind: 'interrupted' }
      const end = pieceEnd(text, start)
      const outcome = await terminal.write(stream, text.slice(start, end))
      if (outcome.kind !== 'written') return outcome
      start = end
    }
    return { kind: 'written' }
  }
  return {
    print: (stream, text) =>
      text.length > PIECE_LENGTH || turns.isDueAtItem() || isInterrupted() ? printPieces(stream, text) : terminal.write(stream, text),
  }
}
