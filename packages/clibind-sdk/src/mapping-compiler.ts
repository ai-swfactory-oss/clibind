import { escapeGlob, type Files, joinPath, normalisePath } from '@ai-swfactory-oss/files'
import { err, fromThrowing, type Ok, ok, type Result } from '@ai-swfactory-oss/fp'

import { compileFiles } from './compile-files'
import type { CompileDiagnostic } from './diagnostic'
import { type CliMapping, type InvalidMapping, type MappingIssue, parseMapping } from './mapping'
import { tailOf } from './path-segments'
import { textAt } from './tree-text'

export type ClibindConfig = Readonly<Record<string, never>>

export interface ClibindPorts {
  readonly files: Files
}

export interface ClibindOptions {
  readonly ports: ClibindPorts
}

export interface CompileRequest {
  readonly mapping: string
}

export interface UnreadableMapping {
  readonly kind: 'unreadable-mapping'
  readonly path: string
  readonly message: string
}

export interface RefusedMapping {
  readonly kind: 'refused-mapping'
  readonly path: string
  readonly issues: readonly MappingIssue[]
  readonly message: string
}

export interface RefusedCompile {
  readonly kind: 'refused-compile'
  readonly diagnostics: readonly CompileDiagnostic[]
  readonly message: string
}

export type CompileFailure = UnreadableMapping | RefusedMapping | RefusedCompile

export interface Clibind {
  readonly compile: (request: CompileRequest) => Promise<Result<readonly string[], CompileFailure>>
}

interface NotJson {
  readonly kind: 'not-json'
}

const SOURCE_DIRECTORY = 'src'

const linesOf = (diagnostics: readonly CompileDiagnostic[]): string =>
  diagnostics.map(({ path, message }) => `${path}: ${message}`).join('\n')

const unreadable = (path: string, message: string): UnreadableMapping => ({
  kind: 'unreadable-mapping',
  path,
  message: linesOf([{ path, message }]),
})

const refusedMapping = (path: string, issues: readonly MappingIssue[]): RefusedMapping => ({
  kind: 'refused-mapping',
  path,
  issues,
  message: linesOf(issues.map(issue => ({ path, message: `${issue.path.join('.')}: ${issue.message}` }))),
})

const mappingOf = (text: string): Result<CliMapping, InvalidMapping | NotJson> => {
  const read = fromThrowing(
    (): Result<CliMapping, InvalidMapping> => parseMapping(JSON.parse(text)),
    (): NotJson => ({ kind: 'not-json' }),
  )
  return read.ok ? read.value : read
}

const readMapping = async (
  files: Files,
  directory: string,
  path: string,
): Promise<Result<CliMapping, UnreadableMapping | RefusedMapping>> => {
  const missing = unreadable(path, 'the mapping is missing or is not JSON')
  const snapshot = await files.snapshot({ root: directory, include: [escapeGlob(tailOf(path.split('/')))], exclude: [] })
  if (snapshot.kind !== 'snapshot') return err(missing)
  const text = textAt(snapshot.tree, path)
  if (!text.ok) return err(missing)
  const mapping = mappingOf(text.value)
  if (mapping.ok) return mapping
  return err(mapping.error.kind === 'not-json' ? missing : refusedMapping(path, mapping.error.issues))
}

const compileMapping = async (files: Files, request: CompileRequest): Promise<Result<readonly string[], CompileFailure>> => {
  const path = normalisePath(request.mapping)
  if (!path.ok) return err(unreadable(request.mapping, 'the mapping is not in the working directory'))
  const directory = path.value.split('/').slice(0, -1).join('/')
  const mapping = await readMapping(files, directory, path.value)
  if (!mapping.ok) return mapping
  const compiled = await compileFiles(files, { directory, output: joinPath(directory, SOURCE_DIRECTORY), mapping: mapping.value })
  if (compiled.ok) return ok(compiled.value.map(output => output.path))
  const { diagnostics } = compiled.error
  return err({ kind: 'refused-compile', diagnostics, message: linesOf(diagnostics) })
}

export const createClibind = (_config: ClibindConfig, { ports }: ClibindOptions): Ok<Clibind> =>
  ok({ compile: request => compileMapping(ports.files, request) })
