import { fromThrowing } from '@ai-swfactory-oss/fp'
import { z } from 'zod'

import type { DataValue } from './json-tree'

export type Parser = 'lines' | 'json' | 'porcelain-v2' | 'exit-code'

export interface CliOutput {
  readonly stdout: string
  readonly exitCode: number
}

export interface PorcelainHeader {
  readonly kind: 'header'
  readonly key: string
  readonly value: string
}

export interface PorcelainChanged {
  readonly kind: 'changed' | 'unmerged'
  readonly xy: string
  readonly path: string
}

export interface PorcelainRenamed {
  readonly kind: 'renamed'
  readonly xy: string
  readonly path: string
  readonly origPath: string
}

export interface PorcelainPath {
  readonly kind: 'untracked' | 'ignored'
  readonly path: string
}

export type PorcelainEntry = PorcelainHeader | PorcelainChanged | PorcelainRenamed | PorcelainPath

export interface LinesResult {
  readonly parser: 'lines'
  readonly value: readonly string[]
}

export interface JsonResult {
  readonly parser: 'json'
  readonly value: DataValue
}

export interface PorcelainResult {
  readonly parser: 'porcelain-v2'
  readonly value: readonly PorcelainEntry[]
}

export interface ExitCodeResult {
  readonly parser: 'exit-code'
  readonly value: boolean
}

export type OperationResult = LinesResult | JsonResult | PorcelainResult | ExitCodeResult

export interface OutputRead {
  readonly success: true
  readonly result: OperationResult
}

export interface OutputFailed {
  readonly success: false
  readonly category: 'failed' | 'unreadable-output'
  readonly message: string
}

interface NotJson {
  readonly kind: 'not-json'
}

const jsonSchema = z.json()

const headOf = (words: readonly string[]): string => words.slice(0, 1).join('')

const linesOf = (text: string): readonly string[] => {
  const lines = text.split('\n')
  return lines.at(-1) === '' ? lines.slice(0, -1) : lines
}

const restOf = (words: readonly string[], from: number): string => words.slice(from).join(' ')

const renamedEntriesOf = (xy: string, paths: readonly string[]): readonly PorcelainEntry[] =>
  paths.length < 2 ? [] : [{ kind: 'renamed', xy, path: headOf(paths), origPath: headOf(paths.slice(1)) }]

const porcelainEntriesOf = (line: string): readonly PorcelainEntry[] => {
  const words = line.split(' ')
  const tag = headOf(words)
  const xy = headOf(words.slice(1))
  if (tag === '#' && words.length >= 3) return [{ kind: 'header', key: xy, value: restOf(words, 2) }]
  if (tag === '1' && words.length >= 9) return [{ kind: 'changed', xy, path: restOf(words, 8) }]
  if (tag === '2' && words.length >= 10) return renamedEntriesOf(xy, restOf(words, 9).split('\t'))
  if (tag === 'u' && words.length >= 11) return [{ kind: 'unmerged', xy, path: restOf(words, 10) }]
  if (tag === '?' && words.length >= 2) return [{ kind: 'untracked', path: restOf(words, 1) }]
  if (tag === '!' && words.length >= 2) return [{ kind: 'ignored', path: restOf(words, 1) }]
  return []
}

const unreadable = (parser: Parser, detail: string): OutputFailed => ({
  success: false,
  category: 'unreadable-output',
  message: `the ${parser} parser could not read the output: ${detail}`,
})

const readJson = (stdout: string): OutputRead | OutputFailed => {
  const read = fromThrowing(
    (): unknown => JSON.parse(stdout),
    (): NotJson => ({ kind: 'not-json' }),
  )
  const json = jsonSchema.safeParse(read.ok ? read.value : undefined)
  return json.success ? { success: true, result: { parser: 'json', value: json.data } } : unreadable('json', 'it is not JSON')
}

const readPorcelain = (stdout: string): OutputRead | OutputFailed => {
  const lines = linesOf(stdout)
  const entries = lines.flatMap(porcelainEntriesOf)
  if (entries.length !== lines.length) return unreadable('porcelain-v2', 'a line is not a porcelain v2 entry')
  return { success: true, result: { parser: 'porcelain-v2', value: entries } }
}

export const readOutput = (parser: Parser, output: CliOutput): OutputRead | OutputFailed => {
  if (parser === 'exit-code') return { success: true, result: { parser, value: output.exitCode === 0 } }
  if (output.exitCode !== 0)
    return { success: false, category: 'failed', message: `the command exited with code ${String(output.exitCode)}` }
  switch (parser) {
    case 'lines':
      return { success: true, result: { parser, value: linesOf(output.stdout) } }
    case 'json':
      return readJson(output.stdout)
    case 'porcelain-v2':
      return readPorcelain(output.stdout)
  }
}
