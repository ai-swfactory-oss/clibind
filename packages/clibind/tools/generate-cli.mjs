import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { cliGenerator } from '@ai-swfactory-oss/clibind-sdk/generate'
import { createNodeFiles } from '@ai-swfactory-oss/files/node'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const PACKAGE = 'packages/clibind'

const mapping = JSON.parse(readFileSync(join(ROOT, PACKAGE, 'cli.mapping.json'), 'utf8'))

const result = await cliGenerator.generate(
  { directory: PACKAGE, output: `${PACKAGE}/src`, mapping },
  { files: createNodeFiles({ root: ROOT }) },
)

if ('kind' in result) throw new Error(result.diagnostics.map(({ path, message }) => `${path}: ${message}`).join('\n'))

for (const { path, bytes } of result.outputs) writeFileSync(join(ROOT, path), bytes)
