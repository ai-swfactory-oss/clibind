import { describe, expect, it } from 'vitest'

import { toolArgsOf } from './tool-args'
import type { ToolOperationData } from './tool-data'

const LOG: ToolOperationData = {
  name: 'log',
  description: 'Lists commits.',
  args: ['log', '--format=%H'],
  input: [
    { kind: 'positional', type: 'string', presence: { kind: 'required' }, field: ['path'], description: 'A path.', hidden: false },
    {
      kind: 'option',
      flag: '--max-count',
      aliases: [],
      env: [],
      type: 'number',
      presence: { kind: 'optional' },
      field: ['limit'],
      description: 'How many.',
      hidden: false,
    },
    {
      kind: 'switch',
      flag: '--merges',
      aliases: [],
      default: false,
      negation: { kind: 'flag', flag: '--no-merges' },
      field: ['merges'],
      description: 'Merges.',
      hidden: false,
    },
    {
      kind: 'switch',
      flag: '--all',
      aliases: [],
      default: false,
      negation: { kind: 'none' },
      field: ['all'],
      description: 'All.',
      hidden: false,
    },
  ],
  output: 'lines',
  exits: {},
}

describe('the argv of an operation', () => {
  it('holds its args, then its options, then its positionals', () => {
    expect(toolArgsOf(LOG, { path: 'src', limit: { kind: 'given', value: 5 }, merges: true, all: true })).toStrictEqual({
      ok: true,
      value: ['log', '--format=%H', '--max-count', '5', '--merges', '--all', 'src'],
    })
  })

  it('holds the flag again for each value of a list', () => {
    expect(
      toolArgsOf(
        {
          ...LOG,
          input: [
            {
              kind: 'repeated-option',
              flag: '--author',
              aliases: [],
              type: 'string',
              presence: { kind: 'optional' },
              field: ['authors'],
              description: 'Who.',
              hidden: false,
            },
          ],
        },
        { authors: ['ana', '-rui'] },
      ),
    ).toStrictEqual({ ok: true, value: ['log', '--format=%H', '--author', 'ana', '--author', '-rui'] })
  })

  it('holds each value of a list with a position', () => {
    expect(
      toolArgsOf(
        {
          ...LOG,
          input: [
            {
              kind: 'repeated-positional',
              type: 'string',
              presence: { kind: 'required' },
              field: ['paths'],
              description: 'Which files.',
              hidden: false,
            },
          ],
        },
        { paths: ['src', 'docs'] },
      ),
    ).toStrictEqual({ ok: true, value: ['log', '--format=%H', 'src', 'docs'] })
  })

  it('leaves out an absent option and a switch that is off, and holds the negation of a switch that has one', () => {
    expect(toolArgsOf(LOG, { path: 'src', limit: { kind: 'absent' }, merges: false, all: false })).toStrictEqual({
      ok: true,
      value: ['log', '--format=%H', '--no-merges', 'src'],
    })
  })
})

describe('an input that does not fit its operation is refused', () => {
  it('a positional that starts with a dash', () => {
    expect(toolArgsOf(LOG, { path: '--output=x', limit: { kind: 'absent' }, merges: false, all: false })).toStrictEqual({
      ok: false,
      error: { kind: 'invalid-input', message: 'the input path starts with a dash, so it would be read as an option' },
    })
  })

  it('a value of a list with a position that starts with a dash', () => {
    expect(
      toolArgsOf(
        {
          ...LOG,
          input: [
            {
              kind: 'repeated-positional',
              type: 'string',
              presence: { kind: 'required' },
              field: ['paths'],
              description: 'Which files.',
              hidden: false,
            },
          ],
        },
        { paths: ['src', '-x'] },
      ),
    ).toStrictEqual({
      ok: false,
      error: { kind: 'invalid-input', message: 'the input paths starts with a dash, so it would be read as an option' },
    })
  })

  it('an input that is missing', () => {
    expect(toolArgsOf(LOG, { limit: { kind: 'absent' }, merges: false, all: false })).toStrictEqual({
      ok: false,
      error: { kind: 'invalid-input', message: 'the input path is missing' },
    })
  })

  it('an input of another type', () => {
    expect(toolArgsOf(LOG, { path: 5, limit: { kind: 'absent' }, merges: false, all: false })).toStrictEqual({
      ok: false,
      error: { kind: 'invalid-input', message: 'the input path is not of its type' },
    })
  })

  it('a switch that is not true or false', () => {
    expect(toolArgsOf(LOG, { path: 'src', limit: { kind: 'absent' }, merges: 'yes', all: false })).toStrictEqual({
      ok: false,
      error: { kind: 'invalid-input', message: 'the input merges is not true or false' },
    })
  })
})
