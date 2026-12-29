import { createMemoryFiles } from '@ai-swfactory-oss/files/memory'
import { assert, beforeAll, describe, expect, it } from 'vitest'

import { CLOCK_MAPPING, CLOCK_SDK } from '../tests/calls'
import { type Clibind, createClibind } from './mapping-compiler'

describe('clibind over a memory files port', () => {
  let clibind: Clibind

  beforeAll(() => {
    const created = createMemoryFiles({
      entries: [
        {
          path: 'packages/clock-cli/broken.json',
          kind: 'file',
          content: btoa('{'),
          executable: false,
          links: 1,
        },
        {
          path: 'packages/clock-cli/cli.mapping.json',
          kind: 'file',
          content: btoa(JSON.stringify(CLOCK_MAPPING)),
          executable: false,
          links: 1,
        },
        { path: 'packages/clock-cli/node_modules/@example/clock-sdk', kind: 'symlink', target: '../../../clock-sdk' },
        {
          path: 'packages/clock-cli/package.json',
          kind: 'file',
          content: btoa('{"name":"@example/clock-cli","version":"1.0.0"}'),
          executable: false,
          links: 1,
        },
        {
          path: 'packages/clock-cli/unnamed.json',
          kind: 'file',
          content: btoa(JSON.stringify({ ...CLOCK_MAPPING, name: '' })),
          executable: false,
          links: 1,
        },
        {
          path: 'packages/clock-cli/wrong.json',
          kind: 'file',
          content: btoa(
            JSON.stringify({
              ...CLOCK_MAPPING,
              groups: { alarm: 'Sets alarms.' },
              commands: [
                {
                  words: ['now'],
                  operation: ['now'],
                  arguments: [],
                  description: 'Prints the time.',
                  hidden: false,
                  input: [],
                  constants: [],
                  output: 'lines',
                  exits: { stopped: 0 },
                },
              ],
            }),
          ),
          executable: false,
          links: 1,
        },
        {
          path: 'packages/clock-sdk/package.json',
          kind: 'file',
          content: btoa('{"name":"@example/clock-sdk","type":"module","exports":{".":{"source":"./src/index.ts"}}}'),
          executable: false,
          links: 1,
        },
        { path: 'packages/clock-sdk/src/index.ts', kind: 'file', content: btoa(CLOCK_SDK), executable: false, links: 1 },
      ],
    })
    assert(created.kind === 'files', 'the initial tree is refused')
    clibind = createClibind({}, { ports: { files: created.files } }).value
  })

  it('compile of the clock mapping in a memory files port returns its output paths', async () => {
    expect(await clibind.compile({ mapping: './packages/clock-cli/cli.mapping.json' })).toStrictEqual({
      ok: true,
      value: ['packages/clock-cli/src/cli.opencli.json', 'packages/clock-cli/src/cli.ts'],
    })
  })

  it('compile of a mapping that is not in the files port returns a failure naming its path', async () => {
    expect(await clibind.compile({ mapping: 'packages/clock-cli/absent.json' })).toStrictEqual({
      ok: false,
      error: {
        kind: 'unreadable-mapping',
        path: 'packages/clock-cli/absent.json',
        message: 'packages/clock-cli/absent.json: the mapping is missing or is not JSON',
      },
    })
  })

  it('compile of a mapping that is not JSON returns a failure naming its path', async () => {
    expect(await clibind.compile({ mapping: 'packages/clock-cli/broken.json' })).toStrictEqual({
      ok: false,
      error: {
        kind: 'unreadable-mapping',
        path: 'packages/clock-cli/broken.json',
        message: 'packages/clock-cli/broken.json: the mapping is missing or is not JSON',
      },
    })
  })

  it.each(['/etc/cli.mapping.json', '../cli.mapping.json'])(
    'compile of %s, outside the working directory, returns a failure naming its path',
    async mapping => {
      expect(await clibind.compile({ mapping })).toMatchObject({ ok: false, error: { kind: 'unreadable-mapping', path: mapping } })
    },
  )

  it('compile of a mapping that does not fit the schema returns a failure naming the key', async () => {
    expect(await clibind.compile({ mapping: 'packages/clock-cli/unnamed.json' })).toMatchObject({
      ok: false,
      error: { kind: 'refused-mapping', path: 'packages/clock-cli/unnamed.json', issues: [{ path: ['name'] }] },
    })
  })

  it('compile of a mapping with two problems returns one failure naming both', async () => {
    expect(await clibind.compile({ mapping: 'packages/clock-cli/wrong.json' })).toStrictEqual({
      ok: false,
      error: {
        kind: 'refused-compile',
        diagnostics: [
          { path: 'packages/clock-cli', message: "the group 'alarm' holds no command" },
          {
            path: 'packages/clock-cli',
            message: "the command 'now' exits 0 for the failure stopped: a code is an integer from 1 to 125",
          },
        ],
        message:
          "packages/clock-cli: the group 'alarm' holds no command\npackages/clock-cli: the command 'now' exits 0 for the failure stopped: a code is an integer from 1 to 125",
      },
    })
  })
})
