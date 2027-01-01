import { describe, expect, it } from 'vitest'

import { textOf } from './text-form'

describe('the text form of a result', () => {
  it('each item of the list is one line of its parts, with nothing between them', () => {
    expect(
      textOf(
        {
          kind: 'text',
          each: ['page', 'calls'],
          line: [
            { kind: 'field', field: ['id'] },
            { kind: 'text', text: '  ' },
            { kind: 'field', field: ['caller', 'known'] },
          ],
        },
        {
          page: {
            calls: [
              { id: 1, caller: { known: true } },
              { id: 2, caller: { known: false } },
            ],
          },
        },
      ),
    ).toStrictEqual({ ok: true, value: '1  true\n2  false\n' })
  })

  it('a result that is a list gives one line per item when no list is named', () => {
    expect(
      textOf({ kind: 'text', each: [], line: [{ kind: 'field', field: ['id'] }] }, [{ id: 'call-1' }, { id: 'call-2' }]),
    ).toStrictEqual({ ok: true, value: 'call-1\ncall-2\n' })
  })

  it('a result that is not a list is one line when no list is named', () => {
    expect(textOf({ kind: 'text', each: [], line: [{ kind: 'field', field: ['id'] }] }, { id: 'call-1' })).toStrictEqual({
      ok: true,
      value: 'call-1\n',
    })
  })

  it('a part that names no field is the item itself', () => {
    expect(
      textOf({ kind: 'text', each: ['lines'], line: [{ kind: 'field', field: [] }] }, { items: ['a', 'b'], lines: ['2 items', 'a', 'b'] }),
    ).toStrictEqual({ ok: true, value: '2 items\na\nb\n' })
  })

  it('an empty list gives no line', () => {
    expect(textOf({ kind: 'text', each: [], line: [{ kind: 'text', text: 'call' }] }, [])).toStrictEqual({ ok: true, value: '' })
  })

  it('a named list that the result does not have is refused', () => {
    expect(textOf({ kind: 'text', each: ['calls'], line: [{ kind: 'text', text: 'call' }] }, { total: 0 })).toStrictEqual({
      ok: false,
      error: { kind: 'not-text' },
    })
  })

  it('a named list that is not a list is refused', () => {
    expect(textOf({ kind: 'text', each: ['calls'], line: [{ kind: 'text', text: 'call' }] }, { calls: 2 })).toStrictEqual({
      ok: false,
      error: { kind: 'not-text' },
    })
  })

  it('a field that the item does not have is refused', () => {
    expect(textOf({ kind: 'text', each: [], line: [{ kind: 'field', field: ['id'] }] }, 'call-1')).toStrictEqual({
      ok: false,
      error: { kind: 'not-text' },
    })
  })

  it('a field that is an object is refused', () => {
    expect(textOf({ kind: 'text', each: [], line: [{ kind: 'field', field: ['caller'] }] }, { caller: {} })).toStrictEqual({
      ok: false,
      error: { kind: 'not-text' },
    })
  })
})
