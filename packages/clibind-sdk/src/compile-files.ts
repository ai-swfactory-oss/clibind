import type { Files } from '@ai-swfactory-oss/files'
import { err, type Result } from '@ai-swfactory-oss/fp'

import { compile, type CompileCall } from './compile'
import { type GeneratedOutput, type Refused, refused } from './diagnostic'
import { MANIFEST } from './manifest-path'
import { packagesFrom } from './packages'

export const compileFiles = async (files: Files, call: CompileCall): Promise<Result<readonly GeneratedOutput[], Refused>> => {
  const manifest = await files.snapshot({ root: call.directory, include: [MANIFEST], exclude: [] })
  if (manifest.kind !== 'snapshot') return err(refused(call.directory, [`the cli's package.json could not be read: ${manifest.reason}`]))
  const packages = await packagesFrom(files, call.directory, [call.mapping.sdk.package])
  return compile({ entries: [...manifest.tree.entries, ...packages.entries] }, call)
}
