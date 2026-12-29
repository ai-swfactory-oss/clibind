import { joinPath, type Tree } from '@ai-swfactory-oss/files'
import { err, fromThrowing, ok, type Result } from '@ai-swfactory-oss/fp'
import { z } from 'zod'

import { MANIFEST } from './manifest-path'
import { type NoFile, textAt } from './tree-text'

export interface NoPackageName {
  readonly kind: 'no-package-name'
}

interface PackageManifest {
  readonly name: Result<string, NoPackageName>
  readonly dependencies: readonly string[]
}

interface NotAManifest {
  readonly kind: 'not-a-manifest'
}

const notAManifest = (): NotAManifest => ({ kind: 'not-a-manifest' })

const noPackageName = (): NoPackageName => ({ kind: 'no-package-name' })

const dependencyMap = z.record(z.string(), z.unknown()).default({})

const nameSchema = z.object({ name: z.string().min(1) })

const dependenciesSchema = z.object({ dependencies: dependencyMap, peerDependencies: dependencyMap })

const parseManifest = (json: unknown): Result<PackageManifest, NotAManifest> => {
  const read = dependenciesSchema.safeParse(json)
  if (!read.success) return err(notAManifest())
  const { dependencies, peerDependencies } = read.data
  const named = nameSchema.safeParse(json)
  return ok({
    name: named.success ? ok(named.data.name) : err(noPackageName()),
    dependencies: [...Object.keys(dependencies), ...Object.keys(peerDependencies)],
  })
}

const manifestAt = (tree: Tree, directory: string): Result<PackageManifest, NotAManifest | NoFile> => {
  const text = textAt(tree, joinPath(directory, MANIFEST))
  if (!text.ok) return text
  const read = fromThrowing((): Result<PackageManifest, NotAManifest> => parseManifest(JSON.parse(text.value)), notAManifest)
  return read.ok ? read.value : read
}

export const packageNameAt = (tree: Tree, directory: string): Result<string, NoPackageName> => {
  const manifest = manifestAt(tree, directory)
  return manifest.ok ? manifest.value.name : err(noPackageName())
}

export const dependenciesAt = (tree: Tree, directory: string): readonly string[] => {
  const manifest = manifestAt(tree, directory)
  return manifest.ok ? manifest.value.dependencies : []
}
