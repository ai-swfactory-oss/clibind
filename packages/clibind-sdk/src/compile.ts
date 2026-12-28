import { joinPath, type Tree } from '@ai-swfactory-oss/files'
import { z } from 'zod'

import { mappingIssues } from './check-mapping'
import { checkSdk } from './check-sdk'
import { CLI_PATH, cliSource, KNOWN_PORTS, OPENCLI_PATH } from './compile-cli'
import { openCliText } from './compile-opencli'
import { type CompileResult, type GeneratedOutput, refused } from './diagnostic'
import { packageNameAt } from './manifest'
import { type CliMapping, mappingSchema } from './mapping'

export interface CompileCall {
  readonly directory: string
  readonly output: string
  readonly mapping: CliMapping
}

const PATH = /^(?:[^/\\]+(?:\/[^/\\]+)*)?$/

export const compileCallSchema: z.ZodType<CompileCall> = z.strictObject({
  directory: z.string().regex(PATH),
  output: z.string().regex(PATH),
  mapping: mappingSchema,
})

const encoder = new TextEncoder()

const outputAt = (directory: string, path: string, text: string): GeneratedOutput => ({
  path: joinPath(directory, path),
  bytes: encoder.encode(text),
})

export const compile = (tree: Tree, call: CompileCall): CompileResult => {
  const { directory, output, mapping } = call
  const packageName = packageNameAt(tree, directory)
  if (packageName === undefined) return refused(directory, ["the cli's package.json is missing or names no package"])
  const issues = mappingIssues(mapping)
  if (issues.length > 0) return refused(directory, issues)
  const sdk = checkSdk(tree, directory, mapping, KNOWN_PORTS)
  if (sdk.kind === 'differs') return refused(directory, sdk.messages)
  return {
    kind: 'compiled',
    outputs: [outputAt(output, OPENCLI_PATH, openCliText(mapping)), outputAt(output, CLI_PATH, cliSource(mapping, packageName, sdk.ports))],
  }
}
