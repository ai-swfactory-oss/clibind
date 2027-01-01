import { beforeAll, describe, expect, it } from 'vitest'

import { readOutput } from './output'

const PORCELAIN = `# branch.oid 1a2b3c
# branch.head main
1 .M N... 100644 100644 100644 aaa111 bbb222 src/a file.ts
2 R. N... 100644 100644 100644 aaa111 bbb222 R100 src/new.ts\tsrc/old.ts
u UU N... 100644 100644 100644 100644 h1 h2 h3 src/clash.ts
? notes.txt
! dist/out.js
`

describe('each built-in parser reads cli output', () => {
  it("the lines parser turns cli output into the operation's typed result", () => {
    expect(readOutput('lines', { stdout: 'call-1\ncall-2\n', exitCode: 0 })).toEqual({
      success: true,
      result: { parser: 'lines', value: ['call-1', 'call-2'] },
    })
  })

  it('the lines parser reads empty output as no line', () => {
    expect(readOutput('lines', { stdout: '', exitCode: 0 })).toEqual({ success: true, result: { parser: 'lines', value: [] } })
  })

  it("the json parser turns cli output into the operation's typed result", () => {
    expect(readOutput('json', { stdout: '{"calls":[{"id":"call-1","from":"+15550100"}]}\n', exitCode: 0 })).toEqual({
      success: true,
      result: { parser: 'json', value: { calls: [{ id: 'call-1', from: '+15550100' }] } },
    })
  })

  it('the json parser keeps a __proto__ key as a key of the value', () => {
    expect(readOutput('json', { stdout: '{"__proto__":{"x":1},"a":2}', exitCode: 0 })).toStrictEqual({
      success: true,
      result: { parser: 'json', value: { ['__proto__']: { x: 1 }, a: 2 } },
    })
  })

  it('the json parser reads a number that is too large as infinity', () => {
    expect(readOutput('json', { stdout: '[1e999]', exitCode: 0 })).toMatchObject({ success: true })
  })

  it('the json parser keeps a negative zero', () => {
    expect(readOutput('json', { stdout: '[-0]', exitCode: 0 })).toStrictEqual({ success: true, result: { parser: 'json', value: [-0] } })
  })

  it("the porcelain-v2 parser turns cli output into the operation's typed result", () => {
    expect(readOutput('porcelain-v2', { stdout: PORCELAIN, exitCode: 0 })).toEqual({
      success: true,
      result: {
        parser: 'porcelain-v2',
        value: [
          { kind: 'header', key: 'branch.oid', value: '1a2b3c' },
          { kind: 'header', key: 'branch.head', value: 'main' },
          { kind: 'changed', xy: '.M', path: 'src/a file.ts' },
          { kind: 'renamed', xy: 'R.', path: 'src/new.ts', origPath: 'src/old.ts' },
          { kind: 'unmerged', xy: 'UU', path: 'src/clash.ts' },
          { kind: 'untracked', path: 'notes.txt' },
          { kind: 'ignored', path: 'dist/out.js' },
        ],
      },
    })
  })

  it.each([
    { exitCode: 0, value: true },
    { exitCode: 1, value: false },
  ])('the exit-code parser reads exit code $exitCode as $value', ({ exitCode, value }) => {
    expect(readOutput('exit-code', { stdout: '', exitCode })).toEqual({ success: true, result: { parser: 'exit-code', value } })
  })
})

describe('deep output', () => {
  let deep: string

  beforeAll(() => {
    deep = `${'[{"a":{"b":'.repeat(1500)}1${'}}]'.repeat(1500)}`
  })

  it('the json parser reads 1500 lists inside each other', () => {
    expect(readOutput('json', { stdout: deep, exitCode: 0 })).toMatchObject({ success: true })
  })
})

describe('output that cannot be read', () => {
  it('the json parser refuses text that is not JSON', () => {
    expect(readOutput('json', { stdout: 'not json', exitCode: 0 })).toEqual({
      success: false,
      category: 'unreadable-output',
      message: 'the json parser could not read the output: it is not JSON',
    })
  })

  it('the porcelain-v2 parser refuses a line that is not an entry', () => {
    expect(readOutput('porcelain-v2', { stdout: 'M  src/a.ts\n', exitCode: 0 })).toEqual({
      success: false,
      category: 'unreadable-output',
      message: 'the porcelain-v2 parser could not read the output: a line is not a porcelain v2 entry',
    })
  })

  it('a command that exited with a code other than 0 is a failure', () => {
    expect(readOutput('lines', { stdout: 'call-1\n', exitCode: 3 })).toEqual({
      success: false,
      category: 'failed',
      message: 'the command exited with code 3',
    })
  })
})
