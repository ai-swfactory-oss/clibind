import { firstOf } from './found'
import type { OpenCliArgument, OpenCliCommand, OpenCliMetadata, OpenCliOption, OpenCliTemplate } from './opencli'

interface Row {
  readonly label: string
  readonly description: string
}

interface Matched {
  readonly path: readonly string[]
  readonly command: OpenCliCommand
}

const RUNTIME_ROWS: readonly Row[] = [
  { label: '-h, --help', description: 'Print this help.' },
  { label: '--version', description: 'Print the version.' },
  { label: '--opencli', description: 'Print the OpenCLI document.' },
]

const matchedIn = (root: OpenCliCommand, valued: ReadonlySet<string>, words: readonly string[]): Matched => {
  let matched: Matched = { path: [root.name], command: root }
  let isValue = false
  for (const word of words) {
    if (isValue) isValue = false
    else if (valued.has(word)) isValue = true
    else if (!word.startsWith('-')) {
      const child = firstOf(matched.command.commands.filter(candidate => candidate.name === word))
      if (child.kind === 'not-found') return matched
      matched = { path: [...matched.path, word], command: child.value }
    }
  }
  return matched
}

const bracketed = (label: string, required: boolean): string => (required ? label : `[${label}]`)

const described = (description: string, acceptedValues: readonly string[], metadata: readonly OpenCliMetadata[]): string =>
  [
    description,
    ...(acceptedValues.length > 0 ? [`One of: ${acceptedValues.join(', ')}.`] : []),
    ...metadata.filter(({ name }) => name === 'default').map(({ value }) => `Default: ${String(value)}.`),
  ].join(' ')

const flagsText = ({ name, metadata }: OpenCliOption): string =>
  [name, ...metadata.filter(entry => entry.name === 'negation').map(({ value }) => String(value))].join(' | ')

const optionRow = (option: OpenCliOption): Row => ({
  label: bracketed([flagsText(option), ...option.arguments.map(value => `<${value.name}>`)].join(' '), option.required),
  description: described(
    option.description,
    option.arguments.flatMap(value => value.acceptedValues),
    option.metadata,
  ),
})

const argumentRow = (argument: OpenCliArgument): Row => ({
  label: bracketed(argument.name, argument.required),
  description: described(argument.description, argument.acceptedValues, argument.metadata),
})

const section = (title: string, rows: readonly Row[]): readonly string[] => {
  if (rows.length === 0) return []
  const width = Math.max(...rows.map(row => row.label.length))
  return [[`${title}:`, ...rows.map(row => `  ${row.label.padEnd(width)}  ${row.description}`)].join('\n')]
}

export const helpText = (template: OpenCliTemplate, words: readonly string[]): string => {
  const root = template.command
  const valued = new Set(root.options.filter(option => option.arguments.length > 0).map(option => option.name))
  const { path, command } = matchedIn(root, valued, words)
  const usage = [
    ...path,
    ...(command.commands.length > 0 ? ['<command>'] : []),
    '[options]',
    ...command.arguments.map(argument => (argument.required ? `<${argument.name}>` : `[${argument.name}]`)),
  ]
  return `${[
    `Usage: ${usage.join(' ')}`,
    command.description,
    ...section(
      'Commands',
      command.commands.map(child => ({ label: child.name, description: child.description })),
    ),
    ...section('Arguments', command.arguments.map(argumentRow)),
    ...section('Options', path.length > 1 ? command.options.map(optionRow) : []),
    ...section('Global options', [...root.options.map(optionRow), ...RUNTIME_ROWS]),
    ...section(
      'Environment',
      root.metadata.filter(({ name }) => name === 'environment').map(({ value }) => argumentRow(value)),
    ),
  ].join('\n\n')}\n`
}
