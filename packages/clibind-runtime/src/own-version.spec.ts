import { createMemoryFiles } from '@ai-swfactory-oss/files/memory'
import { assert, beforeAll, describe, expect, it } from 'vitest'

import { createOwnVersionReader, type OwnVersionReader } from './own-version'

describe('the own-version reader finds the installed version', () => {
  let reader: OwnVersionReader

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        {
          path: 'install/node_modules/@acme/calls-cli/dist/package.json',
          kind: 'file',
          content: btoa('{"name":"calls-cli-dist","version":"9.9.9"}'),
          executable: false,
          links: 1,
        },
        {
          path: 'install/node_modules/@acme/calls-cli/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":"2.0.22"}'),
          executable: false,
          links: 1,
        },
        {
          path: 'install/package.json',
          kind: 'file',
          content: btoa('{"name":"consumer","version":"1.0.0"}'),
          executable: false,
          links: 1,
        },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    reader = createOwnVersionReader({ ports: { files: created.files } })
  })

  it('the own-version reader over memory files returns found with the version from the nearest package.json up the tree whose name is the given package', async () => {
    expect(
      await reader.read({ packageName: '@acme/calls-cli', fromPath: 'install/node_modules/@acme/calls-cli/dist/cli.js' }),
    ).toMatchObject({ version: '2.0.22' })
  })
})

describe('the own-version reader reports no version', () => {
  let reader: OwnVersionReader

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        { path: 'broken/package.json', kind: 'file', content: btoa('{'), executable: false, links: 1 },
        { path: 'unversioned/package.json', kind: 'file', content: btoa('{"name":"@acme/calls-cli"}'), executable: false, links: 1 },
        { path: 'other/package.json', kind: 'file', content: btoa('{"name":"consumer","version":"1.0.0"}'), executable: false, links: 1 },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    reader = createOwnVersionReader({ ports: { files: created.files } })
  })

  it.each(['broken/cli.js', 'unversioned/cli.js', 'other/cli.js', 'absent/cli.js'])(
    'the own-version reader returns no-version from %s, where no package.json up the tree names the given package with a version',
    async fromPath => {
      expect(await reader.read({ packageName: '@acme/calls-cli', fromPath })).toStrictEqual({ kind: 'no-version' })
    },
  )
})
