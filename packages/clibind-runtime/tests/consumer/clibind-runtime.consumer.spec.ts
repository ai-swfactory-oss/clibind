import * as published from '@ai-swfactory-oss/clibind-runtime'
import { createMemoryFiles } from '@ai-swfactory-oss/files/memory'
import { createMemoryOwnProcess } from '@ai-swfactory-oss/process/memory'
import { createMemoryTerminal } from '@ai-swfactory-oss/terminal/memory'
import { assert, beforeAll, describe, expect, it } from 'vitest'

describe('the published clibind-runtime entry', () => {
  it('the published clibind-runtime entry exports createClibindRuntime', () => {
    expect(Object.keys(published)).toContain('createClibindRuntime')
  })

  it('the published clibind-runtime entry exports failureCodeOf', () => {
    expect(Object.keys(published)).toContain('failureCodeOf')
  })

  it('the published clibind-runtime entry exports openCliOf', () => {
    expect(Object.keys(published)).toContain('openCliOf')
  })

  it('the published clibind-runtime entry exports readCli', () => {
    expect(Object.keys(published)).toContain('readCli')
  })

  it('the published clibind-runtime entry exports readOutput', () => {
    expect(Object.keys(published)).toContain('readOutput')
  })

  it('the published clibind-runtime entry exports createCliRunner', () => {
    expect(Object.keys(published)).toContain('createCliRunner')
  })

  it('the published clibind-runtime entry exports nothing else', () => {
    expect(Object.keys(published)).toHaveLength(6)
  })
})

describe('a failure with a declared exit code', () => {
  let run: unknown

  beforeAll(async () => {
    const terminal = createMemoryTerminal({ input: '', output: [], closed: [], writes: { kind: 'immediate' } })
    const process = createMemoryOwnProcess({ exitCodes: [] })
    const created = createMemoryFiles({ entries: [] })
    assert(created.kind === 'files', 'the empty tree is refused')
    await published.createClibindRuntime({ ports: { terminal, process, files: created.files } }).main(
      {
        argv: ['release'],
        env: {},
        versionFrom: { packageName: 'numbers', fromPath: 'numbers/dist/cli.js' },
        opencli: {
          opencli: '0.1',
          info: { title: 'numbers' },
          command: {
            name: 'numbers',
            description: 'Holds numbers.',
            hidden: false,
            options: [],
            arguments: [],
            commands: [],
            exitCodes: [],
            metadata: [],
          },
        },
        globals: {},
      },
      config => ({ ok: true, value: config }),
      command =>
        command(
          { words: ['release'], input: {}, output: 'exit-code', exits: [{ kind: 'not-found', code: published.failureCodeOf(3) }] },
          () => Promise.resolve({ ok: false, error: { kind: 'not-found', message: 'there is no such number' } }),
        ),
    )
    run = { exitCodes: process.state().exitCodes, output: terminal.state().output }
  })

  it('a failure of the kind not-found, declared as 3, writes its message to stderr, writes nothing to stdout and exits 3', () => {
    expect(run).toStrictEqual({ exitCodes: [3], output: [{ stream: 'stderr', text: 'there is no such number\n' }] })
  })
})

describe('a stream that fails with a declared exit code', () => {
  let run: unknown

  beforeAll(async () => {
    const terminal = createMemoryTerminal({ input: '', output: [], closed: [], writes: { kind: 'immediate' } })
    const process = createMemoryOwnProcess({ exitCodes: [] })
    const created = createMemoryFiles({ entries: [] })
    assert(created.kind === 'files', 'the empty tree is refused')
    await published.createClibindRuntime({ ports: { terminal, process, files: created.files } }).main(
      {
        argv: ['follow'],
        env: {},
        versionFrom: { packageName: 'numbers', fromPath: 'numbers/dist/cli.js' },
        opencli: {
          opencli: '0.1',
          info: { title: 'numbers' },
          command: {
            name: 'numbers',
            description: 'Holds numbers.',
            hidden: false,
            options: [],
            arguments: [],
            commands: [],
            exitCodes: [],
            metadata: [],
          },
        },
        globals: {},
      },
      config => ({ ok: true, value: config }),
      (_, stream) =>
        stream(
          { words: ['follow'], input: {}, output: 'line-stream', exits: [{ kind: 'offline', code: published.failureCodeOf(4) }] },
          async function* () {
            await Promise.resolve()
            yield { ok: true, value: '+15550100' }
            yield { ok: false, error: { kind: 'offline', message: 'the exchange is offline' } }
          },
        ),
    )
    run = { exitCodes: process.state().exitCodes, output: terminal.state().output }
  })

  it('a stream that fails with the kind offline, declared as 4, keeps its first item on stdout and exits 4', () => {
    expect(run).toStrictEqual({
      exitCodes: [4],
      output: [
        { stream: 'stdout', text: '+15550100\n' },
        { stream: 'stderr', text: 'the exchange is offline\n' },
      ],
    })
  })
})
