import { describe, expect, it } from 'vitest'

import { readTool } from './read-tool'

const LINES = { description: 'Lists commits.', args: ['log'], output: { lines: {} } }

describe('a tool file', () => {
  it('is read into its operations', () => {
    expect(
      readTool({
        name: 'git',
        operations: {
          log: {
            ...LINES,
            input: { limit: { number: { flag: '--max-count', description: 'How many.' } } },
            exits: { 'not-a-repository': 128 },
          },
        },
      }),
    ).toMatchObject({
      value: {
        name: 'git',
        operations: [
          { name: 'log', args: ['log'], input: [{ flag: '--max-count', field: ['limit'] }], exits: { 'not-a-repository': 128 } },
        ],
      },
    })
  })
})

describe('a tool file is refused, naming the place', () => {
  it('no operations', () => {
    expect(readTool({ name: 'git', operations: {} })).toMatchObject({
      error: { issues: ['operations: A tool needs at least one operation'] },
    })
  })

  it('two parsers', () => {
    expect(readTool({ name: 'git', operations: { log: { ...LINES, output: { lines: {}, json: {} } } } })).toMatchObject({
      error: { issues: ['operations.log.output: An operation has one parser'] },
    })
  })

  it('an unknown parser', () => {
    expect(readTool({ name: 'git', operations: { log: { ...LINES, output: { xml: {} } } } })).toMatchObject({
      error: { issues: ['operations.log.output: There is no parser xml, only lines, json, porcelain-v2, exit-code'] },
    })
  })

  it('two names for one exit code', () => {
    expect(readTool({ name: 'git', operations: { log: { ...LINES, exits: { lost: 2, gone: 2 } } } })).toMatchObject({
      error: { issues: ['operations.log.exits: Each exit code has one name'] },
    })
  })

  it('an input with a default', () => {
    expect(
      readTool({
        name: 'git',
        operations: { log: { ...LINES, input: { limit: { number: { flag: '-n', default: 5, description: 'How many.' } } } } },
      }),
    ).toMatchObject({ error: { issues: ['operations.log.input.limit: An input of an operation has no default'] } })
  })

  it('an input read from a variable', () => {
    expect(
      readTool({
        name: 'git',
        operations: { log: { ...LINES, input: { since: { string: { flag: '--since', env: 'GIT_SINCE', description: 'Day.' } } } } },
      }),
    ).toMatchObject({ error: { issues: ['operations.log.input.since: An input of an operation is not read from the environment'] } })
  })

  it('an input with a second flag', () => {
    expect(
      readTool({
        name: 'git',
        operations: { log: { ...LINES, input: { all: { switch: { flag: '--all', aliases: ['-a'], description: 'All.' } } } } },
      }),
    ).toMatchObject({ error: { issues: ['operations.log.input.all: An input of an operation has one flag'] } })
  })

  it('a switch that is on by default', () => {
    expect(
      readTool({
        name: 'git',
        operations: {
          log: { ...LINES, input: { all: { switch: { flag: '--all', default: true, negation: '--no-all', description: 'All.' } } } },
        },
      }),
    ).toMatchObject({ error: { issues: ['operations.log.input.all: A switch of an operation has no default'] } })
  })

  it('an input that is hidden', () => {
    expect(
      readTool({
        name: 'git',
        operations: { log: { ...LINES, input: { since: { 'optional-string': { flag: '--since', hidden: true, description: 'Day.' } } } } },
      }),
    ).toMatchObject({ error: { issues: ['operations.log.input.since: An input of an operation cannot be hidden'] } })
  })

  it('an input inside another', () => {
    expect(
      readTool({
        name: 'git',
        operations: { log: { ...LINES, input: { filter: { since: { string: { flag: '--since', description: 'Day.' } } } } } },
      }),
    ).toMatchObject({ error: { issues: ['operations.log.input.filter.since: An input of an operation is one name'] } })
  })

  it('a constant', () => {
    expect(readTool({ name: 'git', operations: { log: { ...LINES, input: { all: { constant: { value: true } } } } } })).toMatchObject({
      error: { issues: ['operations.log.input: A constant of an operation is one of its args'] },
    })
  })

  it('inputs that are places', () => {
    expect(
      readTool({
        name: 'git',
        operations: { log: { ...LINES, input: { '0': { string: { position: 1, name: 'path', description: 'A path.' } } } } },
      }),
    ).toMatchObject({ error: { issues: ['operations.log.input: The inputs of an operation have names, not places'] } })
  })

  it('an input of an operation that can read stdin is refused naming its path', () => {
    expect(
      readTool({
        name: 'git',
        operations: { log: { ...LINES, input: { path: { string: { position: 1, stdin: {}, description: 'A path.' } } } } },
      }),
    ).toMatchObject({ error: { issues: ['operations.log.input.path: An input of an operation is not read from stdin'] } })
  })

  it('an input of an operation that is the whole of stdin is refused naming its path', () => {
    expect(
      readTool({ name: 'git', operations: { log: { ...LINES, input: { patch: { 'stdin-text': { description: 'A patch.' } } } } } }),
    ).toMatchObject({ error: { issues: ['operations.log.input.patch: An input of an operation is not read from stdin'] } })
  })
})
