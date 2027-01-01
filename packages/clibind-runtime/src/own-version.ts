import type { Files } from '@ai-swfactory-oss/files'
import { err, fromThrowing, ok, type Result } from '@ai-swfactory-oss/fp'

import { firstOf, type Found } from './found'

export type OwnVersion = { readonly kind: 'found'; readonly version: string } | { readonly kind: 'no-version' }

export interface OwnVersionRequest {
  readonly packageName: string
  readonly fromPath: string
}

interface OwnVersionReaderPorts {
  readonly files: Files
}

export interface OwnVersionReaderOptions {
  readonly ports: OwnVersionReaderPorts
}

export interface OwnVersionReader {
  readonly read: (request: OwnVersionRequest) => Promise<OwnVersion>
}

interface Manifest {
  readonly name: Found<string>
  readonly version: OwnVersion
}

interface NotAManifest {
  readonly kind: 'not-a-manifest'
}

type Level = { readonly kind: 'manifest'; readonly manifest: Manifest } | { readonly kind: 'none' } | { readonly kind: 'unreadable' }

const MANIFEST = 'package.json'

const decoder = new TextDecoder()

const notAManifest = (): NotAManifest => ({ kind: 'not-a-manifest' })

const directoriesAbove = (path: string): readonly string[] => {
  const segments = path.split('/').slice(0, -1)
  const directories: string[] = []
  for (let length = segments.length; length > 0; length -= 1) directories.push(segments.slice(0, length).join('/'))
  return [...directories, '']
}

const manifestPathIn = (directory: string): string => (directory === '' ? MANIFEST : `${directory}/${MANIFEST}`)

const parseManifest = (json: unknown): Result<Manifest, NotAManifest> => {
  if (typeof json !== 'object' || json === null) return err(notAManifest())
  const name = 'name' in json ? json.name : null
  const version = 'version' in json ? json.version : null
  return ok({
    name: typeof name === 'string' ? { kind: 'found', value: name } : { kind: 'not-found' },
    version: typeof version === 'string' ? { kind: 'found', version } : { kind: 'no-version' },
  })
}

const manifestOf = (text: string): Result<Manifest, NotAManifest> => {
  const read = fromThrowing((): Result<Manifest, NotAManifest> => parseManifest(JSON.parse(text)), notAManifest)
  return read.ok ? read.value : read
}

const levelOf = async (files: Files, directory: string): Promise<Level> => {
  const snapshot = await files.snapshot({ root: directory, include: [MANIFEST], exclude: [] })
  if (snapshot.kind !== 'snapshot') return { kind: 'unreadable' }
  const manifestPath = manifestPathIn(directory)
  const file = firstOf(snapshot.tree.entries.flatMap(entry => (entry.kind === 'file' && entry.path === manifestPath ? [entry] : [])))
  if (file.kind === 'not-found') return { kind: 'none' }
  const manifest = manifestOf(decoder.decode(file.value.content))
  return manifest.ok ? { kind: 'manifest', manifest: manifest.value } : { kind: 'none' }
}

const isNamed = ({ name }: Manifest, packageName: string): boolean => name.kind === 'found' && name.value === packageName

const searchFrom = async (files: Files, request: OwnVersionRequest): Promise<OwnVersion> => {
  for (const directory of directoriesAbove(request.fromPath)) {
    const level = await levelOf(files, directory)
    if (level.kind === 'unreadable') return { kind: 'no-version' }
    if (level.kind === 'none' || !isNamed(level.manifest, request.packageName)) continue
    if (level.manifest.version.kind === 'found') return level.manifest.version
  }
  return { kind: 'no-version' }
}

export const createOwnVersionReader = ({ ports }: OwnVersionReaderOptions): OwnVersionReader => ({
  read: request => searchFrom(ports.files, request),
})
