import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import { z } from 'zod'

import type { InputData } from './cli-data'
import type { DataValue } from './json-tree'
import type { Parser } from './output'
import { readInput } from './read-input'
import { checked, joined, type Read, zodIssues } from './read-issues'
import { takesDash } from './stdin-input'
import type { ToolData, ToolInputData, ToolOperationData } from './tool-data'

export interface InvalidTool {
  readonly kind: 'invalid-tool'
  readonly issues: readonly string[]
  readonly message: string
}

const PARSERS: readonly Parser[] = ['lines', 'json', 'porcelain-v2', 'exit-code']

const LOWEST_CODE = 1

const HIGHEST_CODE = 255

const text = z.string().min(1)

const operationSchema = z.strictObject({
  description: text,
  args: z.array(z.string()),
  input: z.record(z.string(), z.json()).default({}),
  output: z.record(z.string(), z.strictObject({})),
  exits: z.record(text, z.int().min(LOWEST_CODE).max(HIGHEST_CODE)).default({}),
})

const toolSchema = z.strictObject({
  name: text,
  operations: z.record(text, z.json()).refine(operations => Object.keys(operations).length > 0, 'A tool needs at least one operation'),
})

const isToolInput = (input: InputData): input is ToolInputData => input.kind !== 'stdin' && (input.kind === 'switch' || !takesDash(input))

const inputIssues = (path: readonly string[], input: InputData): readonly string[] => {
  const place = [...path, ...input.field]
  if (!isToolInput(input)) return checked(place, [[true, 'An input of an operation is not read from stdin']])
  return checked(place, [
    [input.field.length !== 1, 'An input of an operation is one name'],
    [
      input.kind !== 'positional' && input.kind !== 'repeated-positional' && input.aliases.length > 0,
      'An input of an operation has one flag',
    ],
    [input.kind === 'option' && input.env.length > 0, 'An input of an operation is not read from the environment'],
    [input.hidden, 'An input of an operation cannot be hidden'],
    [input.kind !== 'switch' && input.presence.kind === 'defaulted', 'An input of an operation has no default'],
    [input.kind === 'switch' && input.default, 'A switch of an operation has no default'],
  ])
}

const readOperation = (name: string, value: DataValue): Read<ToolOperationData> => {
  const path = ['operations', name]
  const read = operationSchema.safeParse(value)
  if (!read.success) return { items: [], issues: zodIssues(path, read.error) }
  const { description, args, exits } = read.data
  const named = Object.keys(read.data.output)
  const codes = Object.values(exits)
  const { items, issues } = readInput([...path, 'input'], read.data.input)
  return {
    items: items.flatMap(({ input }) =>
      PARSERS.filter(parser => named.includes(parser)).map(output => ({
        name,
        description,
        args,
        input: input.filter(isToolInput),
        output,
        exits,
      })),
    ),
    issues: [
      ...checked(
        [...path, 'output'],
        [
          [named.length !== 1, 'An operation has one parser'],
          ...named.map(
            parser => [!PARSERS.some(known => known === parser), `There is no parser ${parser}, only ${PARSERS.join(', ')}`] as const,
          ),
        ],
      ),
      ...checked([...path, 'exits'], [[new Set(codes).size !== codes.length, 'Each exit code has one name']]),
      ...issues,
      ...items.flatMap(({ arguments: places, constants, input }) => [
        ...checked(
          [...path, 'input'],
          [
            [places.length > 0, 'The inputs of an operation have names, not places'],
            [constants.length > 0, 'A constant of an operation is one of its args'],
          ],
        ),
        ...input.flatMap(item => inputIssues([...path, 'input'], item)),
      ]),
    ],
  }
}

const invalid = (issues: readonly string[]): Result<never, InvalidTool> =>
  err({ kind: 'invalid-tool', issues, message: `the tool file is not valid:\n${issues.join('\n')}` })

export const readTool = (data: DataValue): Result<ToolData, InvalidTool> => {
  const read = toolSchema.safeParse(data)
  if (!read.success) return invalid(zodIssues([], read.error))
  const { items, issues } = joined(Object.entries(read.data.operations).map(([name, value]) => readOperation(name, value)))
  return issues.length === 0 ? ok({ name: read.data.name, operations: items }) : invalid(issues)
}
