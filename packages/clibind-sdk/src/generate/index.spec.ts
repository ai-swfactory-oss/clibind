import { treeToJson } from '@ai-swfactory-oss/files'
import { createMemoryFiles } from '@ai-swfactory-oss/files/memory'
import { describe, expect, it } from 'vitest'

import { callOf, CALLS_MAPPING, CALLS_SDK, callsTree } from '../../tests/calls'
import { compile } from '../compile'
import { cliGenerator } from './index'

describe('the cli generator', () => {
  it('generate over a memory files port returns the outputs compile returns and leaves the files as they were', async () => {
    const tree = callsTree(CALLS_SDK)
    const call = callOf(CALLS_MAPPING)
    const created = createMemoryFiles(treeToJson(tree))
    const generated =
      created.kind === 'files'
        ? { result: await cliGenerator.generate(call, { files: created.files }), files: created.files.state().entries.length }
        : created
    const compiled = compile(tree, call)

    expect(generated).toStrictEqual({
      result: { outputs: compiled.kind === 'compiled' ? compiled.outputs : compiled, secrets: [] },
      files: tree.entries.length,
    })
  })

  it('the call schema refuses an output path outside the repository', () => {
    const read = cliGenerator.callSchema.safeParse({ ...callOf(CALLS_MAPPING), output: '/etc' })

    expect(read.error?.issues.map(issue => issue.path)).toStrictEqual([['output']])
  })
})
