import { createMemoryProcess } from '@ai-swfactory-oss/process/memory'
import { assert, beforeAll, describe, expect, it } from 'vitest'

import { createTool, type ToolOptions } from './create-tool'

const PROGRAM = { program: { package: 'git', version: '2.52.0' }, cwd: '.', env: { LC_ALL: 'C' }, timeLimitMs: 1000 }

const RUN = { ...PROGRAM, input: { entries: [] }, stdin: '' }

const RECORDED = createMemoryProcess({
  entries: [
    {
      invocation: { ...RUN, args: ['status', '--porcelain=v2'] },
      execution: { kind: 'exited', exitCode: 0, stdout: 'PyBub3Rlcy50eHQK', stderr: '', changes: [] },
    },
    {
      invocation: { ...RUN, args: ['log', '--max-count', '2', 'src'] },
      execution: { kind: 'exited', exitCode: 0, stdout: 'YzEKYzIK', stderr: '', changes: [] },
    },
    {
      invocation: { ...RUN, args: ['log', '--max-count', '2', 'gone'] },
      execution: { kind: 'exited', exitCode: 128, stdout: '', stderr: 'ZmF0YWw6IG5vdCBhIGdpdCByZXBvc2l0b3J5Cg==', changes: [] },
    },
    {
      invocation: { ...RUN, args: ['log', '--max-count', '2', 'odd'] },
      execution: { kind: 'exited', exitCode: 2, stdout: '', stderr: '', changes: [] },
    },
    {
      invocation: { ...RUN, args: ['log', '--max-count', '2', 'binary'] },
      execution: { kind: 'exited', exitCode: 0, stdout: '/w==', stderr: '', changes: [] },
    },
    {
      invocation: { ...RUN, args: ['log', '--max-count', '2', 'slow'] },
      execution: { kind: 'timed-out', stdout: '', stderr: '', changes: [] },
    },
    {
      invocation: { ...RUN, args: ['log', '--max-count', '2', 'killed'] },
      execution: { kind: 'signalled', signal: 'SIGKILL', stdout: '', stderr: '', changes: [] },
    },
    {
      invocation: { ...RUN, args: ['log', '--max-count', '2', 'absent'] },
      execution: { kind: 'not-started', reason: 'not-found', message: 'there is no such file' },
    },
    { invocation: { ...RUN, args: ['diff', '--quiet'] }, execution: { kind: 'exited', exitCode: 1, stdout: '', stderr: '', changes: [] } },
    {
      invocation: { ...RUN, args: ['diff', '--quiet', '--cached'] },
      execution: { kind: 'exited', exitCode: 129, stdout: '', stderr: 'dXNhZ2U6IGdpdCBkaWZmCg==', changes: [] },
    },
    { invocation: { ...RUN, args: ['show'] }, execution: { kind: 'exited', exitCode: 0, stdout: 'bm90IGpzb24=', stderr: '', changes: [] } },
    {
      invocation: { ...RUN, args: ['marked'] },
      execution: { kind: 'exited', exitCode: 0, stdout: '77u/eyJhIjoxfQ==', stderr: '', changes: [] },
    },
  ],
})
assert(RECORDED.kind === 'process', 'the recorded runs are refused')
const { process } = RECORDED

const CREATED = createTool(
  {
    name: 'git',
    operations: {
      status: { description: 'Lists changed files.', args: ['status', '--porcelain=v2'], output: { 'porcelain-v2': {} } },
      log: {
        description: 'Lists commits.',
        args: ['log'],
        input: {
          limit: { number: { flag: '--max-count', description: 'How many.' } },
          path: { string: { position: 1, description: 'A path.' } },
        },
        output: { lines: {} },
        exits: { 'not-a-repository': 128 },
      },
      isClean: {
        description: 'Says whether nothing changed.',
        args: ['diff', '--quiet'],
        input: { staged: { switch: { flag: '--cached', description: 'The index.' } } },
        output: { 'exit-code': {} },
      },
      show: { description: 'Prints a commit.', args: ['show'], output: { json: {} } },
      marked: { description: 'Prints a marked commit.', args: ['marked'], output: { json: {} } },
    },
  },
  { ...PROGRAM, location: 'bin/git', input: { entries: [] }, ports: { process } },
)
assert(CREATED.ok, 'the tool file is refused')
const { value: git } = CREATED

describe('an operation of a tool file', () => {
  it('an operation over status --porcelain=v2 spawns exactly that argv', async () => {
    expect(await git.status()).toMatchObject({ ok: true, value: [{ path: 'notes.txt' }] })
  })

  it('passes its inputs in the argv', async () => {
    expect(await git.log({ limit: 2, path: 'src' })).toStrictEqual({ ok: true, value: ['c1', 'c2'] })
  })

  it('an argv the process port does not know is not answered', async () => {
    expect(await git.log({ limit: 3, path: 'src' })).toMatchObject({
      error: { message: 'git log was not run: the process port does not know this invocation' },
    })
  })

  it('the exit-code parser reads the code 1 as false', async () => {
    expect(await git.isClean({ staged: false })).toStrictEqual({ ok: true, value: false })
  })

  it('json output that starts with a byte order mark is read without it', async () => {
    expect(await git.marked()).toStrictEqual({ ok: true, value: { a: 1 } })
  })
})

describe('an operation that fails', () => {
  it('an exit code the file names gives that name, with what the program wrote to stderr', async () => {
    expect(await git.log({ limit: 2, path: 'gone' })).toStrictEqual({
      ok: false,
      error: { kind: 'named-exit', name: 'not-a-repository', message: 'fatal: not a git repository', exitCode: 128 },
    })
  })

  it('an exit code the file does not name is a failure that holds the code', async () => {
    expect(await git.log({ limit: 2, path: 'odd' })).toMatchObject({
      error: { message: 'git log exited with code 2', exitCode: 2 },
    })
  })

  it('the exit-code parser does not read a code above 1 as false', async () => {
    expect(await git.isClean({ staged: true })).toMatchObject({ error: { message: 'usage: git diff', exitCode: 129 } })
  })

  it('output that is not UTF-8 is refused', async () => {
    expect(await git.log({ limit: 2, path: 'binary' })).toMatchObject({
      error: { message: 'the output of git log is not UTF-8 text' },
    })
  })

  it('output its parser cannot read is refused', async () => {
    expect(await git.show()).toMatchObject({ ok: false })
  })

  it('a run past its time limit says so', async () => {
    expect(await git.log({ limit: 2, path: 'slow' })).toMatchObject({
      error: { message: 'git log did not end within its time limit' },
    })
  })

  it('a run ended by a signal names the signal', async () => {
    expect(await git.log({ limit: 2, path: 'killed' })).toMatchObject({
      error: { message: 'git log was ended by the signal SIGKILL' },
    })
  })

  it('a program that does not start gives the reason', async () => {
    expect(await git.log({ limit: 2, path: 'absent' })).toMatchObject({
      error: { message: 'git log did not start: there is no such file' },
    })
  })

  it('an input that would be read as an option is refused before anything is spawned', async () => {
    expect(await git.log({ limit: 2, path: '--output=x' })).toMatchObject({ ok: false })
  })
})

describe('a tool file that is not valid', () => {
  let options: ToolOptions

  beforeAll(() => {
    options = { ...PROGRAM, location: 'bin/git', input: { entries: [] }, ports: { process } }
  })

  it('an operation that names an unknown parser is refused naming the parser', () => {
    expect(
      createTool({ name: 'git', operations: { log: { description: 'Lists commits.', args: ['log'], output: { xml: {} } } } }, options),
    ).toMatchObject({
      error: { issues: ['operations.log.output: There is no parser xml, only lines, json, porcelain-v2, exit-code'] },
    })
  })
})
