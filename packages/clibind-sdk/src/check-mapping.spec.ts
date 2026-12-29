import { describe, expect, it } from 'vitest'

import { CALLS_MAPPING, LIST } from '../tests/calls'
import { mappingIssues } from './check-mapping'

describe('a mapping that is wrong by itself', () => {
  it('a mapping that is right has no issue', () => {
    expect(mappingIssues(CALLS_MAPPING)).toStrictEqual([])
  })

  it.each([
    {
      code: 0,
      issue: "the command 'calls list' exits 0 for the failure not-found: a code is an integer from 1 to 125",
    },
    {
      code: -1,
      issue: "the command 'calls list' exits -1 for the failure not-found: a code is an integer from 1 to 125",
    },
    {
      code: 126,
      issue: "the command 'calls list' exits 126 for the failure not-found: a code is an integer from 1 to 125",
    },
  ])('an exit code of $code is refused naming the command and the kind', ({ code, issue }) => {
    expect(mappingIssues({ ...CALLS_MAPPING, commands: [{ ...LIST, exits: { 'not-found': code } }] })).toStrictEqual([issue])
  })

  it.each([
    { flag: '--help', issue: 'the flag --help belongs to the runtime' },
    { flag: '-h', issue: 'the flag -h belongs to the runtime' },
    { flag: '--version', issue: 'the flag --version belongs to the runtime' },
    { flag: '--opencli', issue: 'the flag --opencli belongs to the runtime' },
  ])('a mapping declaring $flag is refused naming the flag', ({ flag, issue }) => {
    expect(
      mappingIssues({
        ...CALLS_MAPPING,
        commands: [{ ...LIST, input: [{ kind: 'option', flag, field: ['filter', 'since'], type: 'string', description: 'First day.' }] }],
      }),
    ).toStrictEqual([issue])
  })

  it('a field outside the declared arguments is refused naming the command and the field', () => {
    expect(mappingIssues({ ...CALLS_MAPPING, commands: [{ ...LIST, arguments: ['filter'] }] })).toStrictEqual([
      "the command 'calls list' fills the field options.details, which is in none of its arguments filter",
    ])
  })

  it('a group with no description is refused naming the group', () => {
    expect(mappingIssues({ ...CALLS_MAPPING, groups: {} })).toStrictEqual(["the group 'calls' has no description"])
  })
})
