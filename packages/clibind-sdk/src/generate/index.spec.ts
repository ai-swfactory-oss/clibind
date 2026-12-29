import { createMemoryFiles } from '@ai-swfactory-oss/files/memory'
import { assert, beforeAll, describe, expect, it } from 'vitest'

import { CLOCK_MAPPING, CLOCK_SDK } from '../../tests/calls'
import { cliGenerator } from './index'

describe('the cli generator', () => {
  let generated: unknown

  beforeAll(async () => {
    const created = createMemoryFiles({
      entries: [
        { path: 'packages/clock-cli/node_modules/@example/clock-sdk', kind: 'symlink', target: '../../../clock-sdk' },
        {
          path: 'packages/clock-cli/package.json',
          kind: 'file',
          content: btoa('{"name":"@example/clock-cli","version":"1.0.0"}'),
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
    const result = await cliGenerator.generate(
      { directory: 'packages/clock-cli', output: 'packages/clock-cli/src', mapping: CLOCK_MAPPING },
      { files: created.files },
    )
    assert('outputs' in result, 'the call is refused')
    generated = {
      paths: result.outputs.map(output => output.path),
      secrets: result.secrets,
      files: created.files.state().entries.map(entry => entry.path),
    }
  })

  it('generate over a memory files port returns the outputs and leaves the files as they were', () => {
    expect(generated).toStrictEqual({
      paths: ['packages/clock-cli/src/cli.opencli.json', 'packages/clock-cli/src/cli.ts'],
      secrets: [],
      files: [
        'packages/clock-cli/node_modules/@example/clock-sdk',
        'packages/clock-cli/package.json',
        'packages/clock-sdk/package.json',
        'packages/clock-sdk/src/index.ts',
      ],
    })
  })

  it('the call schema refuses an output path outside the repository', () => {
    expect(
      cliGenerator.callSchema['~standard'].validate({ directory: 'packages/clock-cli', output: '/etc', mapping: CLOCK_MAPPING }),
    ).toMatchObject({ issues: [{ path: ['output'] }] })
  })

  it('the key of a call depends on the package.json of its cli and on its sdk', () => {
    expect(
      cliGenerator.keyDependencies({ directory: 'packages/clock-cli', output: 'packages/clock-cli/src', mapping: CLOCK_MAPPING }),
    ).toStrictEqual(['packages/clock-cli/package.json', 'packages/clock-cli/node_modules/@example/clock-sdk'])
  })
})
