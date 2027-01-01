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

describe('a manifest copied without its version', () => {
  let reader: OwnVersionReader

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        { path: 'calls/dist/package.json', kind: 'file', content: btoa('{"name":"@acme/calls-cli"}'), executable: false, links: 1 },
        {
          path: 'calls/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":"2.0.22"}'),
          executable: false,
          links: 1,
        },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    reader = createOwnVersionReader({ ports: { files: created.files } })
  })

  it('a manifest with the name and no version is passed over', async () => {
    expect(await reader.read({ packageName: '@acme/calls-cli', fromPath: 'calls/dist/cli.js' })).toMatchObject({ version: '2.0.22' })
  })
})

describe('a manifest copied with a number as its version', () => {
  let reader: OwnVersionReader

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        {
          path: 'calls/dist/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":3}'),
          executable: false,
          links: 1,
        },
        {
          path: 'calls/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":"2.0.22"}'),
          executable: false,
          links: 1,
        },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    reader = createOwnVersionReader({ ports: { files: created.files } })
  })

  it('a manifest whose version is not a string is passed over', async () => {
    expect(await reader.read({ packageName: '@acme/calls-cli', fromPath: 'calls/dist/cli.js' })).toMatchObject({ version: '2.0.22' })
  })
})

describe('two manifests without a version', () => {
  let reader: OwnVersionReader

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        { path: 'calls/dist/package.json', kind: 'file', content: btoa('{"name":"@acme/calls-cli"}'), executable: false, links: 1 },
        { path: 'calls/package.json', kind: 'file', content: btoa('{"name":"@acme/calls-cli"}'), executable: false, links: 1 },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    reader = createOwnVersionReader({ ports: { files: created.files } })
  })

  it('no version is found when no manifest with the name has one', async () => {
    expect(await reader.read({ packageName: '@acme/calls-cli', fromPath: 'calls/dist/cli.js' })).toStrictEqual({ kind: 'no-version' })
  })
})

describe('two manifests with a version', () => {
  let reader: OwnVersionReader

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        {
          path: 'calls/dist/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":"3.1.0"}'),
          executable: false,
          links: 1,
        },
        {
          path: 'calls/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":"2.0.22"}'),
          executable: false,
          links: 1,
        },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    reader = createOwnVersionReader({ ports: { files: created.files } })
  })

  it('a nearer manifest with the name and a version wins', async () => {
    expect(await reader.read({ packageName: '@acme/calls-cli', fromPath: 'calls/dist/cli.js' })).toMatchObject({ version: '3.1.0' })
  })
})

describe('a manifest with another name between two with the name', () => {
  let reader: OwnVersionReader

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        { path: 'calls/dist/bin/package.json', kind: 'file', content: btoa('{"name":"@acme/calls-cli"}'), executable: false, links: 1 },
        {
          path: 'calls/dist/package.json',
          kind: 'file',
          content: btoa('{"name":"calls-dist","version":"9.9.9"}'),
          executable: false,
          links: 1,
        },
        {
          path: 'calls/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":"2.0.22"}'),
          executable: false,
          links: 1,
        },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    reader = createOwnVersionReader({ ports: { files: created.files } })
  })

  it('a manifest with another name after one without a version is passed over', async () => {
    expect(await reader.read({ packageName: '@acme/calls-cli', fromPath: 'calls/dist/bin/cli.js' })).toMatchObject({ version: '2.0.22' })
  })
})

describe('a folder that cannot be read below a manifest with a version', () => {
  let reader: OwnVersionReader

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        {
          path: 'acme/calls/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":"2.0.22"}'),
          executable: false,
          links: 1,
        },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    reader = createOwnVersionReader({ ports: { files: created.files } })
  })

  it('a folder that cannot be read ends the search', async () => {
    expect(await reader.read({ packageName: '@acme/calls-cli', fromPath: 'acme/calls/../../../cli.js' })).toStrictEqual({
      kind: 'no-version',
    })
  })
})

describe('an entry and its manifest in the topmost folder', () => {
  let reader: OwnVersionReader

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        {
          path: 'package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":"2.0.22"}'),
          executable: false,
          links: 1,
        },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    reader = createOwnVersionReader({ ports: { files: created.files } })
  })

  it('a manifest in the topmost folder is found', async () => {
    expect(await reader.read({ packageName: '@acme/calls-cli', fromPath: 'cli.js' })).toMatchObject({ version: '2.0.22' })
  })
})

describe('a nearer manifest with an empty version below one with a version', () => {
  let reader: OwnVersionReader

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        {
          path: 'calls/dist/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":""}'),
          executable: false,
          links: 1,
        },
        {
          path: 'calls/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":"2.0.22"}'),
          executable: false,
          links: 1,
        },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    reader = createOwnVersionReader({ ports: { files: created.files } })
  })

  it('a nearer manifest with the name and an empty version wins', async () => {
    expect(await reader.read({ packageName: '@acme/calls-cli', fromPath: 'calls/dist/cli.js' })).toMatchObject({ version: '' })
  })
})

describe('a folder beside the entry that holds a manifest with the name', () => {
  let reader: OwnVersionReader

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        {
          path: 'calls/dist/extra/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":"9.9.9"}'),
          executable: false,
          links: 1,
        },
        {
          path: 'calls/package.json',
          kind: 'file',
          content: btoa('{"name":"@acme/calls-cli","version":"2.0.22"}'),
          executable: false,
          links: 1,
        },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    reader = createOwnVersionReader({ ports: { files: created.files } })
  })

  it('a manifest in a folder beside the entry is not used', async () => {
    expect(await reader.read({ packageName: '@acme/calls-cli', fromPath: 'calls/dist/cli.js' })).toMatchObject({ version: '2.0.22' })
  })
})
