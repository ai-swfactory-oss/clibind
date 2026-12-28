import { escapeGlob, type Files, joinPath, type Tree, type TreeEntry } from '@ai-swfactory-oss/files'

import { fieldsAt, isFields } from './manifest'

const MODULES = 'node_modules'

const MANIFEST = 'package.json'

const SOURCES = [MANIFEST, '**/*.ts', '**/*.mts', '**/*.cts']

const NOT_SOURCES = [`${MODULES}/**`, `**/${MODULES}/**`, '**/*.spec.ts']

const DEPENDENCY_FIELDS = ['dependencies', 'peerDependencies']

interface Found {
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

const foundAt = async (files: Files, path: string): Promise<Found | undefined> => {
  const manifest = await entriesOf(files, path, [MANIFEST], [])
  if (manifest.length > 0) return { directory: path, links: [] }
  const parent = parentOf(path)
  const [link] = await entriesOf(files, parent, [escapeGlob(path.slice(parent.length + 1))], [])
  return link?.kind === 'symlink' ? { directory: targetOf(path, link.target), links: [link] } : undefined
}

const found = async (files: Files, from: string, name: string): Promise<Found | undefined> => {
  for (const directory of directoriesFrom(from)) {
    if (directory === MODULES || directory.endsWith(`/${MODULES}`)) continue
    const at = await foundAt(files, joinPath(directory, `${MODULES}/${name}`))
    if (at !== undefined) return at
  }
  return undefined
}

const dependenciesIn = (tree: Tree, directory: string): readonly string[] => {
  const fields = fieldsAt(tree, `${directory}/${MANIFEST}`) ?? {}
  return DEPENDENCY_FIELDS.flatMap(field => {
    const declared = fields[field]
    return isFields(declared) ? Object.keys(declared) : []
  })
}

export const packagesFrom = async (files: Files, from: string, names: readonly string[]): Promise<Tree> => {
  const entries = new Map<string, TreeEntry>()
  const read = new Set<string>()
  const pending = names.map(name => ({ from, name }))
  for (let next = pending.shift(); next !== undefined; next = pending.shift()) {
    const package_ = await found(files, next.from, next.name)
    if (package_ === undefined) continue
    for (const link of package_.links) entries.set(link.path, link)
    const { directory } = package_
    if (read.has(directory)) continue
    read.add(directory)
    const sources = await entriesOf(files, directory, SOURCES, NOT_SOURCES)
    for (const entry of sources) entries.set(entry.path, entry)
    for (const name of dependenciesIn({ entries: sources }, directory)) pending.push({ from: directory, name })
  }
  return { entries: [...entries.values()] }
}
