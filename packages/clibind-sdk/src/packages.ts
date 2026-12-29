import { escapeGlob, type Files, joinPath, type Tree, type TreeEntry } from '@ai-swfactory-oss/files'

import { dependenciesAt } from './manifest'
import { MANIFEST } from './manifest-path'

const MODULES = 'node_modules'

const SOURCES = [MANIFEST, '**/*.ts', '**/*.mts', '**/*.cts']

const NOT_SOURCES = [`${MODULES}/**`, `**/${MODULES}/**`, '**/*.spec.ts']

interface InstalledPackage {
  readonly directory: string
  readonly links: readonly TreeEntry[]
}

const parentOf = (path: string): string => path.slice(0, Math.max(path.lastIndexOf('/'), 0))

const directoriesFrom = (directory: string): readonly string[] =>
  directory === '' ? [''] : [directory, ...directoriesFrom(parentOf(directory))]

const targetOf = (link: string, target: string): string => {
  const segments = parentOf(link).split('/')
  for (const segment of target.split('/')) {
    if (segment === '..') segments.pop()
    else if (segment !== '' && segment !== '.') segments.push(segment)
  }
  return segments.join('/')
}

const entriesOf = async (files: Files, root: string, include: readonly string[], exclude: readonly string[]): Promise<Tree['entries']> => {
  const snapshot = await files.snapshot({ root, include, exclude })
  return snapshot.kind === 'snapshot' ? snapshot.tree.entries : []
}

const installedAt = async (files: Files, path: string): Promise<readonly InstalledPackage[]> => {
  const manifest = await entriesOf(files, path, [MANIFEST], [])
  if (manifest.length > 0) return [{ directory: path, links: [] }]
  const parent = parentOf(path)
  const links = await entriesOf(files, parent, [escapeGlob(path.slice(parent.length + 1))], [])
  return links.flatMap(link => (link.kind === 'symlink' ? [{ directory: targetOf(path, link.target), links: [link] }] : []))
}

const isInsideModules = (directory: string): boolean => directory === MODULES || directory.endsWith(`/${MODULES}`)

const installed = async (files: Files, from: string, name: string): Promise<readonly InstalledPackage[]> => {
  for (const directory of directoriesFrom(from)) {
    if (isInsideModules(directory)) continue
    const packages = await installedAt(files, joinPath(directory, `${MODULES}/${name}`))
    if (packages.length > 0) return packages
  }
  return []
}

export const packagesFrom = async (files: Files, from: string, names: readonly string[]): Promise<Tree> => {
  const entries = new Map<string, TreeEntry>()
  const read = new Set<string>()
  const wanted = names.map(name => ({ from, name }))
  for (const next of wanted) {
    for (const { directory, links } of await installed(files, next.from, next.name)) {
      for (const link of links) entries.set(link.path, link)
      if (read.has(directory)) continue
      read.add(directory)
      const sources = await entriesOf(files, directory, SOURCES, NOT_SOURCES)
      for (const entry of sources) entries.set(entry.path, entry)
      for (const name of dependenciesAt({ entries: sources }, directory)) wanted.push({ from: directory, name })
    }
  }
  return { entries: [...entries.values()] }
}
