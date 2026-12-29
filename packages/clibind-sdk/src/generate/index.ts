import { type Files, joinPath } from '@ai-swfactory-oss/files'

import type { CompileCall } from '../compile'
import { parseCompileCall } from '../compile-call'
import { compileFiles } from '../compile-files'
import type { GeneratedOutput, Refused } from '../diagnostic'
import { MANIFEST } from '../manifest-path'
import type { MappingIssue } from '../mapping'

export type { CompileCall } from '../compile'
export type { CompileDiagnostic, GeneratedOutput, Refused } from '../diagnostic'

export interface GenerateResult {
  readonly outputs: readonly GeneratedOutput[]
  readonly secrets: readonly { readonly reference: string; readonly value: string }[]
}

export interface GeneratePorts {
  readonly files: Files
}

export type CallCheck = { readonly value: CompileCall } | { readonly issues: readonly MappingIssue[] }

export interface CallSchema {
  readonly '~standard': {
    readonly version: 1
    readonly vendor: string
    readonly validate: (call: unknown) => CallCheck
  }
}

export interface CliGenerator {
  readonly callSchema: CallSchema
  readonly ports: readonly 'files'[]
  readonly keyDependencies: (call: unknown) => readonly string[]
  readonly needs: { readonly accounts: readonly string[]; readonly platform: readonly string[]; readonly network: boolean }
  readonly generate: (call: CompileCall, ports: GeneratePorts) => Promise<GenerateResult | Refused>
}

const callSchema: CallSchema = {
  '~standard': {
    version: 1,
    vendor: 'cli-compiler',
    validate: call => {
      const read = parseCompileCall(call)
      return read.ok ? { value: read.value } : { issues: read.error.issues }
    },
  },
}

export const cliGenerator: CliGenerator = {
  callSchema,
  ports: ['files'],
  keyDependencies: call => {
    const read = parseCompileCall(call)
    if (!read.ok) return []
    const { directory, mapping } = read.value
    return [joinPath(directory, MANIFEST), joinPath(directory, `node_modules/${mapping.sdk.package}`)]
  },
  needs: { accounts: [], platform: [], network: false },
  generate: async (call, { files }) => {
    const compiled = await compileFiles(files, call)
    return compiled.ok ? { outputs: compiled.value, secrets: [] } : compiled.error
  },
}
