import { describe, expect, it } from 'vitest'

import { readField } from './field-schema'

describe('an input of a CLI file', () => {
  it('a string with no default is required', () => {
    expect(readField(['input', 'day'], { string: { flag: '--day', description: 'A day.' } })).toStrictEqual({
      items: [
        {
          kind: 'typed',
          name: '',
          flag: '--day',
          aliases: [],
          position: 0,
          env: [],
          hidden: false,
          description: 'A day.',
          input: { type: 'string', presence: { kind: 'required' } },
        },
      ],
      issues: [],
    })
  })

  it('a number with a default takes it when it is left out', () => {
    expect(readField(['input', 'day'], { number: { flag: '--day', description: 'A day.', default: 20 } })).toStrictEqual({
      items: [
        {
          kind: 'typed',
          name: '',
          flag: '--day',
          aliases: [],
          position: 0,
          env: [],
          hidden: false,
          description: 'A day.',
          input: { type: 'number', presence: { kind: 'defaulted', value: 20 } },
        },
      ],
      issues: [],
    })
  })

  it('a choice takes the words that are the keys of its values', () => {
    expect(
      readField(['input', 'day'], { choice: { flag: '--day', description: 'A day.', values: { first: {}, last: {} } } }),
    ).toStrictEqual({
      items: [
        {
          kind: 'typed',
          name: '',
          flag: '--day',
          aliases: [],
          position: 0,
          env: [],
          hidden: false,
          description: 'A day.',
          input: { type: { kind: 'choice', values: ['first', 'last'] }, presence: { kind: 'required' } },
        },
      ],
      issues: [],
    })
  })

  it('an optional string may be left out', () => {
    expect(readField(['input', 'day'], { 'optional-string': { flag: '--day', description: 'A day.' } })).toStrictEqual({
      items: [
        {
          kind: 'typed',
          name: '',
          flag: '--day',
          aliases: [],
          position: 0,
          env: [],
          hidden: false,
          description: 'A day.',
          input: { type: 'string', presence: { kind: 'optional' } },
        },
      ],
      issues: [],
    })
  })

  it('an optional number may be left out', () => {
    expect(readField(['input', 'day'], { 'optional-number': { flag: '--day', description: 'A day.' } })).toStrictEqual({
      items: [
        {
          kind: 'typed',
          name: '',
          flag: '--day',
          aliases: [],
          position: 0,
          env: [],
          hidden: false,
          description: 'A day.',
          input: { type: 'number', presence: { kind: 'optional' } },
        },
      ],
      issues: [],
    })
  })

  it('an optional choice may be left out', () => {
    expect(
      readField(['input', 'day'], { 'optional-choice': { flag: '--day', description: 'A day.', values: { first: {} } } }),
    ).toStrictEqual({
      items: [
        {
          kind: 'typed',
          name: '',
          flag: '--day',
          aliases: [],
          position: 0,
          env: [],
          hidden: false,
          description: 'A day.',
          input: { type: { kind: 'choice', values: ['first'] }, presence: { kind: 'optional' } },
        },
      ],
      issues: [],
    })
  })

  it('several variables are kept in order', () => {
    expect(readField(['input', 'day'], { string: { flag: '--day', env: ['LOG_DAY', 'DAY'], description: 'A day.' } })).toMatchObject({
      items: [{ env: ['LOG_DAY', 'DAY'] }],
      issues: [],
    })
  })

  it('an empty list of variables is refused naming its place', () => {
    expect(readField(['input', 'day'], { string: { flag: '--day', env: [], description: 'A day.' } })).toMatchObject({
      items: [],
      issues: ['input.day.string.env: Too small: expected array to have >=1 items'],
    })
  })

  it('a text that is not the name of a variable is refused naming its place', () => {
    expect(readField(['input', 'day'], { string: { flag: '--day', env: 'LOG DAY', description: 'A day.' } })).toStrictEqual({
      items: [],
      issues: ['input.day.string.env: This is not the name of an environment variable, nor a list of names'],
    })
  })

  it('a variable named twice is refused naming its place', () => {
    expect(readField(['input', 'day'], { string: { flag: '--day', env: ['DAY', 'DAY'], description: 'A day.' } })).toStrictEqual({
      items: [],
      issues: ['input.day.string.env: Each variable is named once'],
    })
  })

  it('a list of strings may be left out', () => {
    expect(readField(['input', 'day'], { strings: { flag: '--day', description: 'Days.' } })).toStrictEqual({
      items: [
        {
          kind: 'list',
          name: '',
          flag: '--day',
          aliases: [],
          position: 0,
          env: [],
          hidden: false,
          description: 'Days.',
          input: { type: 'string', presence: { kind: 'optional' } },
        },
      ],
      issues: [],
    })
  })

  it('a list of numbers that is required needs at least one', () => {
    expect(readField(['input', 'day'], { numbers: { flag: '--day', description: 'Days.', required: true } })).toMatchObject({
      items: [{ input: { type: 'number', presence: { kind: 'required' } } }],
      issues: [],
    })
  })

  it('a list of words of a choice takes the keys of its values', () => {
    expect(
      readField(['input', 'day'], { choices: { flag: '--day', description: 'Days.', values: { first: {}, last: {} } } }),
    ).toMatchObject({
      items: [{ input: { type: { values: ['first', 'last'] }, presence: { kind: 'optional' } } }],
      issues: [],
    })
  })

  it('a list with a default is refused naming its place', () => {
    expect(readField(['input', 'day'], { strings: { flag: '--day', description: 'Days.', default: [] } })).toStrictEqual({
      items: [],
      issues: ['input.day.strings: Unrecognized key: "default"'],
    })
  })

  it('a list that is required and hidden is refused naming its place', () => {
    expect(readField(['input', 'day'], { strings: { flag: '--day', description: 'Days.', required: true, hidden: true } })).toMatchObject({
      issues: ['input.day.strings: An input that is required cannot be hidden'],
    })
  })

  it('a switch is off and has no negation', () => {
    expect(readField(['input', 'day'], { switch: { flag: '--day', description: 'A day.' } })).toStrictEqual({
      items: [
        {
          kind: 'switch',
          name: '',
          flag: '--day',
          aliases: [],
          position: 0,
          env: [],
          hidden: false,
          description: 'A day.',
          default: false,
          negation: { kind: 'none' },
        },
      ],
      issues: [],
    })
  })

  it('a switch that is on names the flag that turns it off', () => {
    expect(
      readField(['input', 'day'], { switch: { flag: '--day', description: 'A day.', default: true, negation: '--no-day' } }),
    ).toStrictEqual({
      items: [
        {
          kind: 'switch',
          name: '',
          flag: '--day',
          aliases: [],
          position: 0,
          env: [],
          hidden: false,
          description: 'A day.',
          default: true,
          negation: { kind: 'flag', flag: '--no-day' },
        },
      ],
      issues: [],
    })
  })

  it('a constant is its value', () => {
    expect(readField(['input', 'day'], { constant: { value: { deep: [1, null] } } })).toStrictEqual({
      items: [{ kind: 'constant', value: { deep: [1, null] } }],
      issues: [],
    })
  })

  it('a constant word is its key', () => {
    expect(readField(['input', 'day'], { 'constant-word': { newest: {} } })).toStrictEqual({
      items: [{ kind: 'constant', value: 'newest' }],
      issues: [],
    })
  })

  it('two types for one input are refused naming its place', () => {
    expect(readField(['input', 'day'], { constant: { value: 1 }, 'constant-word': { newest: {} } })).toMatchObject({
      issues: ['input.day: An input has one type'],
    })
  })

  it('a constant word with two words is refused naming its place', () => {
    expect(readField(['input', 'day'], { 'constant-word': { newest: {}, oldest: {} } })).toMatchObject({
      issues: ['input.day.constant-word: A constant has one word'],
    })
  })

  it('a choice with no words is refused naming its place', () => {
    expect(readField(['input', 'day'], { choice: { flag: '--day', description: 'A day.', values: {} } })).toMatchObject({
      issues: ['input.day.choice.values: A choice needs at least one word'],
    })
  })
})
