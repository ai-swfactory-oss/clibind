import { joinPath, type Tree } from '@ai-swfactory-oss/files'
import { err, ok, type Result } from '@ai-swfactory-oss/fp'

import { mappingIssues } from './check-mapping'
import { checkSdk } from './check-sdk'
import { CLI_PATH, cliSource, KNOWN_PORTS, OPENCLI_PATH } from './compile-cli'
import { openCliText } from './compile-opencli'
import { type GeneratedOutput, type Refused, refused } from './diagnostic'
import { packageNameAt } from './manifest'
import type { CliMapping } from './mapping'

export interface CompileCall {
  readonly directory: string
  readonly output: string
  readonly mapping: CliMapping
}

const encoder = new TextEncoder()

const outputAt = (directory: string, path: string, text: string): GeneratedOutput => ({
  path: joinPath(directory, path),
  bytes: encoder.encode(text),
})

export const compile = (tree: Tree, call: CompileCall): Result<readonly GeneratedOutput[], Refused> => {
  const { directory, output, mapping } = call
  const packageName = packageNameAt(tree, directory)
  if (!packageName.ok) return err(refused(directory, ["the cli's package.json is missing or names no package"]))
  const issues = mappingIssues(mapping)
  if (issues.length > 0) return err(refused(directory, issues))
  const sdk = checkSdk(tree, directory, mapping, KNOWN_PORTS)
  if (sdk.kind === 'differs') return err(refused(directory, sdk.messages))
  return ok([
    outputAt(output, OPENCLI_PATH, openCliText(mapping)),
    outputAt(output, CLI_PATH, cliSource(mapping, packageName.value, sdk.ports)),
  ])
}
