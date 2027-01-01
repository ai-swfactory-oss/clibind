import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import { z } from 'zod'

import type { CliData, CommandData, ResultExitData } from './cli-data'
import { cliIssues } from './cli-issues'
import type { OutputForm, StreamForm } from './ending'
import { flag } from './field-schema'
import type { JsonSwitch } from './json-switch'
import { type DataObject, type DataValue, type FileValue, isObject, type Leaf, leavesOf } from './json-tree'
import type { GivenOrAbsent } from './presence'
import { readGlobals, readInput } from './read-input'
import { checked, joined, type Read, zodIssues } from './read-issues'
import type { LinePart, TextForm } from './text-form'

export interface InvalidCli {
  readonly kind: 'invalid-cli'
  readonly issues: readonly string[]
  readonly message: string
}

const WORD = /^[A-Za-z0-9][-A-Za-z0-9_]*$/

const WORDS = /^(?:[A-Za-z0-9][-A-Za-z0-9_]*(?: [A-Za-z0-9][-A-Za-z0-9_]*)*)?$/

const LOWEST_CODE = 0

const HIGHEST_CODE = 125

const USAGE_CODE = 64

const DEFECT_CODE = 1

const text = z.string().min(1)

const exitCode = z.int().min(LOWEST_CODE).max(HIGHEST_CODE)

const tree = z.record(z.string(), z.json())

const mark = z.strictObject({})

const isEmptyObject = (value: DataValue): boolean => isObject(value) && Object.keys(value).length === 0

const fieldPath = tree
  .transform(names => leavesOf(names, () => false))
  .refine(leaves => leaves.length < 2 && leaves.every(({ value }) => isEmptyObject(value)), 'A path names one field')
  .transform(leaves => leaves.flatMap(({ path }) => path))

const linePart = z.union([
  z.strictObject({ text: z.string() }).transform((part): LinePart => ({ kind: 'text', text: part.text })),
  z
    .strictObject({ field: fieldPath.refine(path => path.length > 0, 'A field has a name') })
    .transform(({ field }): LinePart => ({ kind: 'field', field })),
])

const THE_ITEM: LinePart = { kind: 'field', field: [] }

const textForm = z
  .strictObject({ each: fieldPath.default([]), line: z.array(linePart).min(1).default([THE_ITEM]) })
  .transform(({ each, line }): TextForm => ({ kind: 'text', each, line }))

const marked = <T extends string>(form: T) => mark.transform((): T => form).optional()

const outputSchema = z
  .strictObject({
    json: marked('json'),
    lines: marked('lines'),
    'exit-code': marked('exit-code'),
    text: textForm.optional(),
    'line-stream': marked('line-stream'),
    'json-stream': marked('json-stream'),
    'child-ending': marked('child-ending'),
  })
  .transform((forms): readonly (OutputForm | StreamForm)[] => Object.values(forms))
  .refine(forms => forms.length === 1, 'A command has one output form')

const commandSchema = z.strictObject({
  description: text,
  hidden: z.boolean().default(false),
  input: tree.default({}),
  output: outputSchema.default(['json']),
  exits: z.record(text, exitCode).default({}),
  resultExits: tree.default({}),
  usageExit: exitCode.default(USAGE_CODE),
  defectExit: exitCode.default(DEFECT_CODE),
  terminal: z.strictObject({ required: mark }).optional(),
})

const NO_CLOSE = 'A close names one operation'

const closePath = tree
  .transform(names => leavesOf(names, () => false))
  .refine(leaves => leaves.length === 1 && leaves.every(({ path, value }) => path.length > 0 && isEmptyObject(value)), NO_CLOSE)
  .transform((leaves): GivenOrAbsent<readonly string[]> => ({ kind: 'given', value: leaves.flatMap(({ path }) => path) }))

const resultExitSchema = z.strictObject({ code: exitCode, description: text })

const cliSchema = z.strictObject({
  name: z.string().regex(WORD),
  description: text,
  globals: tree.default({}),
  jsonSwitch: z
    .strictObject({ flag, description: text })
    .transform((value): GivenOrAbsent<JsonSwitch> => ({ kind: 'given', value }))
    .default({ kind: 'absent' }),
  groups: z.record(text, text).default({}),
  close: closePath.default({ kind: 'absent' }),
  commands: tree.refine(commands => Object.keys(commands).length > 0, 'A CLI needs at least one command'),
})

const isCommand = ({ description }: DataObject): boolean => typeof description === 'string'

const isResultExit = ({ code }: DataObject): boolean => code !== undefined && !isObject(code)

const readResultExit =
  (path: readonly string[]) =>
  (leaf: Leaf): Read<ResultExitData> => {
    const read = resultExitSchema.safeParse(leaf.value)
    if (!read.success) return { items: [], issues: zodIssues([...path, ...leaf.path], read.error) }
    return { items: [{ ...read.data, field: leaf.path.slice(0, -1), value: leaf.path.slice(-1).join('') }], issues: [] }
  }

const isStream = (form: OutputForm | StreamForm): boolean => form === 'line-stream' || form === 'json-stream'

const readCommand = (leaf: Leaf): Read<CommandData> => {
  const path = ['commands', ...leaf.path]
  const words = leaf.path.slice(-1).join('')
  const operation = leaf.path.slice(0, -1)
  const read = commandSchema.safeParse(leaf.value)
  if (!read.success) return { items: [], issues: zodIssues(path, read.error) }
  const { input, output, resultExits, terminal, ...rest } = read.data
  const results = joined(leavesOf(resultExits, isResultExit).map(readResultExit([...path, 'resultExits'])))
  const fields = new Set(results.items.map(({ field }) => field.join('.')))
  const { items, issues } = readInput([...path, 'input'], input)
  return {
    items: items.flatMap(values =>
      output.map(form => ({
        ...rest,
        ...values,
        resultExits: results.items,
        words: words === '' ? [] : words.split(' '),
        operation,
        output: form,
        needsTerminal: terminal !== undefined,
      })),
    ),
    issues: [
      ...checked(path, [
        [!WORDS.test(words), 'The words of a command are separated by one space'],
        [operation.length === 0, 'A command is under the operation it calls'],
      ]),
      ...checked(
        [...path, 'resultExits'],
        [
          [fields.size > 1, 'The codes of a result are for the values of one field'],
          [fields.size > 0 && output.some(isStream), 'A stream has no code for its result'],
          [fields.size > 0 && output.includes('child-ending'), 'A child that ended has no code for its result'],
        ],
      ),
      ...results.issues,
      ...issues,
    ],
  }
}

const invalid = (issues: readonly string[]): Result<never, InvalidCli> =>
  err({ kind: 'invalid-cli', issues, message: `the CLI file is not valid:\n${issues.join('\n')}` })

export const readCli = (data: FileValue): Result<CliData, InvalidCli> => {
  const read = cliSchema.safeParse(data)
  if (!read.success) return invalid(zodIssues([], read.error))
  const { name, description, groups, close, jsonSwitch } = read.data
  const globals = readGlobals(read.data.globals)
  const commands = joined(leavesOf(read.data.commands, isCommand).map(readCommand))
  const cli = { name, description, globals: globals.items, jsonSwitch, groups, close, commands: commands.items }
  const own = [...globals.issues, ...commands.issues]
  const issues = own.length > 0 ? own : cliIssues(cli)
  return issues.length === 0 ? ok(cli) : invalid(issues)
}
