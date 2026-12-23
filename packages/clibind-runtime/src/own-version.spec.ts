import type { TreeEntryJson } from '@ai-swfactory-oss/files'
import { createMemoryFiles } from '@ai-swfactory-oss/files/memory'
import { describe, expect, it } from 'vitest'

import { createOwnVersionReader } from './own-version'

const CLI_PACKAGE = '@acme/calls-cli'

const CLI_ROOT = 'install/node_modules/@acme/calls-cli'

const RUNNING_MODULE = `${CLI_ROOT}/dist/cli.js`

const manifest = (path: string, fields: Readonly<Record<string, string>>): TreeEntryJson => ({
  path,
  kind: 'file',
  content: btoa(JSON.stringify(fields)),
  executable: false,
})

describe('the own-version reader finds the installed version', () => {
  it('the own-version reader over memory files returns found with the version from the nearest package.json up the tree whose name is the given package', async () => {
    const created = createMemoryFiles({
      entries: [
        manifest(`${CLI_ROOT}/dist/package.json`, { name: 'calls-cli-dist', version: '9.9.9' }),
        manifest(`${CLI_ROOT}/package.json`, { name: CLI_PACKAGE, version: '2.0.22' }),
        manifest('install/package.json', { name: 'consumer', version: '1.0.0' }),
      ],
    })

    const read =
      created.kind === 'files'
        ? await createOwnVersionReader({ ports: { files: created.files } }).read({ packageName: CLI_PACKAGE, fromPath: RUNNING_MODULE })
        : created

    expect(read).toEqual({ kind: 'found', version: '2.0.22' })
  })
})

const readOver = async (entries: readonly TreeEntryJson[]): Promise<unknown> => {
  const created = createMemoryFiles({ entries })
  return created.kind === 'files'
    ? createOwnVersionReader({ ports: { files: created.files } }).read({ packageName: CLI_PACKAGE, fromPath: RUNNING_MODULE })
    : created
}

describe('the own-version reader reports no version', () => {
  it('the own-version reader returns no-version when no package.json up the tree names the given package with a version', async () => {
    expect([
      await readOver([manifest(`${CLI_ROOT}/package.json`, { name: CLI_PACKAGE })]),
      await readOver([manifest('install/package.json', { name: 'consumer', version: '1.0.0' })]),
    ]).toEqual([{ kind: 'no-version' }, { kind: 'no-version' }])
  })
})
