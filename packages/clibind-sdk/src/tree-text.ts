import type { Tree } from '@ai-swfactory-oss/files'
import { err, ok, type Result } from '@ai-swfactory-oss/fp'

export interface NoFile {
  readonly kind: 'no-file'
}

const decoder = new TextDecoder()

export const textAt = (tree: Tree, path: string): Result<string, NoFile> => {
  const texts = tree.entries.flatMap(entry => (entry.kind === 'file' && entry.path === path ? [decoder.decode(entry.content)] : []))
  return texts.length === 0 ? err({ kind: 'no-file' }) : ok(texts.join(''))
}
