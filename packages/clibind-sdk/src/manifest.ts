import { joinPath, type Tree } from '@ai-swfactory-oss/files'

export type Fields = Readonly<Record<string, unknown>>

const decoder = new TextDecoder()

export const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null && !Array.isArray(value)

const parsedJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

export const fieldsAt = (tree: Tree, path: string): Fields | undefined => {
  const entry = tree.entries.find(candidate => candidate.path === path)
  if (entry?.kind !== 'file') return undefined
  const fields = parsedJson(decoder.decode(entry.content))
  return isFields(fields) ? fields : undefined
}

export const packageNameAt = (tree: Tree, directory: string): string | undefined => {
  const name = fieldsAt(tree, joinPath(directory, 'package.json'))?.name
  return typeof name === 'string' ? name : undefined
}
