import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import { z } from 'zod'

import type { CliData, CommandData } from './cli-data'
import { cliIssues } from './cli-issues'
import { type DataObject, type DataValue, type Leaf, leavesOf } from './json-tree'
import { readGlobals, readInput } from './read-input'
import { checked, joined, type Read, zodIssues } from './read-issues'

export interface InvalidCli {
  readonly kind: 'invalid-cli'
  readonly issues: readonly string[]
  readonly message: string
}

const WORD = /^[A-Za-z0-9][-A-Za-z0-9_]*$/

const WORDS = /^(?:[A-Za-z0-9][-A-Za-z0-9_]*(?: [A-Za-z0-9][-A-Za-z0-9_]*)*)?$/

const LOWEST_CODE = 1

const HIGHEST_CODE = 125

const text = z.string().min(1)

const tree = z.record(z.string(), z.json())

const mark = z.strictObject({})

const OUTPUT_FORMS = ['json', 'lines', 'exit-code', 'line-stream', 'json-stream'] as const

const outputSchema = z
  .partialRecord(z.enum(OUTPUT_FORMS), mark)
  .transform(forms => OUTPUT_FORMS.filter(form => forms[form] !== undefined))
  .refine(forms => forms.length === 1, 'A command has one output form')

const commandSchema = z.strictObject({
  description: text,
  hidden: z.boolean().default(false),
  input: tree.default({}),
  output: outputSchema.default(['json']),
  exits: z.record(text, z.int().min(LOWEST_CODE).max(HIGHEST_CODE)).default({}),
})

const cliSchema = z.strictObject({
  name: z.string().regex(WORD),
  description: text,
  globals: tree.default({}),
  groups: z.record(text, text).default({}),
  commands: tree.refine(commands => Object.keys(commands).length > 0, 'A CLI needs at least one command'),
})

const isCommand = ({ description }: DataObject): boolean => typeof description === 'string'

const readCommand = (leaf: Leaf): Read<CommandData> => {
  const path = ['commands', ...leaf.path]
  const words = leaf.path.slice(-1).join('')
  const operation = leaf.path.slice(0, -1)
  const read = commandSchema.safeParse(leaf.value)
  if (!read.success) return { items: [], issues: zodIssues(path, read.error) }
  const { input, output, ...rest } = read.data
  const { items, issues } = readInput([...path, 'input'], input)
  return {
    items: items.flatMap(fields =>
      output.map(form => ({ ...rest, ...fields, words: words === '' ? [] : words.split(' '), operation, output: form })),
    ),
    issues: [
      ...checked(path, [
        [!WORDS.test(words), 'The words of a command are separated by one space'],
        [operation.length === 0, 'A command is under the operation it calls'],
      ]),
      ...issues,
    ],
  }
}

const invalid = (issues: readonly string[]): Result<never, InvalidCli> =>
  err({ kind: 'invalid-cli', issues, message: `the CLI file is not valid:\n${issues.join('\n')}` })

export const readCli = (data: DataValue): Result<CliData, InvalidCli> => {
  const read = cliSchema.safeParse(data)
  if (!read.success) return invalid(zodIssues([], read.error))
  const { name, description, groups } = read.data
  const globals = readGlobals(read.data.globals)
  const commands = joined(leavesOf(read.data.commands, isCommand).map(readCommand))
  const cli = { name, description, globals: globals.items, groups, commands: commands.items }
  const own = [...globals.issues, ...commands.issues]
  const issues = own.length > 0 ? own : cliIssues(cli)
  return issues.length === 0 ? ok(cli) : invalid(issues)
}
