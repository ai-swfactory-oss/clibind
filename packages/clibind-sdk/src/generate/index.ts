import { type Files, joinPath } from '@ai-swfactory-oss/files'
import type { z } from 'zod'

import { compile, type CompileCall, compileCallSchema } from '../compile'
import { type GeneratedOutput, type Refused, refused } from '../diagnostic'
import { packagesFrom } from '../packages'

export type { CompileCall } from '../compile'
export type { CompileDiagnostic, GeneratedOutput, Refused } from '../diagnostic'

export interface GenerateResult {
  readonly outputs: readonly GeneratedOutput[]
  readonly secrets: readonly { readonly reference: string; readonly value: string }[]
}

export interface GeneratePorts {
  readonly files: Files
}

export interface CliGenerator {
  readonly callSchema: z.ZodType<CompileCall>
  readonly ports: readonly 'files'[]
  readonly keyDependencies: (call: unknown) => readonly string[]
  readonly needs: { readonly accounts: readonly string[]; readonly platform: readonly string[]; readonly network: boolean }
  readonly generate: (call: CompileCall, ports: GeneratePorts) => Promise<GenerateResult | Refused>
}

const generate = async (call: CompileCall, { files }: GeneratePorts): Promise<GenerateResult | Refused> => {
  const manifest = await files.snapshot({ root: call.directory, include: ['package.json'], exclude: [] })
  if (manifest.kind !== 'snapshot') return refused(call.directory, [`the cli's package.json could not be read: ${manifest.reason}`])
  const packages = await packagesFrom(files, call.directory, [call.mapping.sdk.package])
  const result = compile({ entries: [...manifest.tree.entries, ...packages.entries] }, call)
  return result.kind === 'refused' ? result : { outputs: result.outputs, secrets: [] }
}

const keyDependencies = (call: unknown): readonly string[] => {
  const read = compileCallSchema.safeParse(call)
  if (!read.success) return []
  const { directory, mapping } = read.data
  return [joinPath(directory, 'package.json'), joinPath(directory, `node_modules/${mapping.sdk.package}`)]
}

export const cliGenerator: CliGenerator = {
  callSchema: compileCallSchema,
  ports: ['files'],
  keyDependencies,
  needs: { accounts: [], platform: [], network: false },
  generate,
}
