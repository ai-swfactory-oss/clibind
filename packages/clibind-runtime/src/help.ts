import type { OpenCliArgument, OpenCliMetadata, OpenCliOption, OpenCliTemplate } from './opencli'
import { isOwnFlag, type ReadArgv, readArgv } from './read-argv'
import { isOfRootCommand } from './root-command'

interface Row {
  readonly label: string
  readonly description: string
}

interface Hideable {
  readonly hidden: boolean
}

const RUNTIME_ROWS: readonly Row[] = [
  { label: '-h, --help', description: 'Print this help.' },
  { label: '--version', description: 'Print the version.' },
  { label: '--opencli', description: 'Print the OpenCLI document.' },
]

const shown = <T extends Hideable>(entries: readonly T[]): readonly T[] => entries.filter(entry => !entry.hidden)

const bracketed = (label: string, required: boolean): string => (required ? label : `[${label}]`)

const described = (description: string, acceptedValues: readonly string[], metadata: readonly OpenCliMetadata[]): string =>
  [
    description,
    ...(acceptedValues.length > 0 ? [`One of: ${acceptedValues.join(', ')}.`] : []),
    ...metadata.filter(({ name }) => name === 'default').map(({ value }) => `Default: ${String(value)}.`),
  ].join(' ')

const flagsText = ({ name, aliases, metadata }: OpenCliOption): string =>
  [[name, ...aliases].join(', '), ...metadata.filter(entry => entry.name === 'negation').map(({ value }) => String(value))].join(' | ')

const repeatMark = (metadata: readonly OpenCliMetadata[]): string => (metadata.some(({ name }) => name === 'repeatable') ? '...' : '')

const optionRow = (option: OpenCliOption): Row => ({
  label: `${bracketed([flagsText(option), ...option.arguments.map(value => `<${value.name}>`)].join(' '), option.required)}${repeatMark(option.metadata)}`,
  description: described(
    option.description,
    option.arguments.flatMap(value => value.acceptedValues),
    option.metadata,
  ),
})

const placed = (read: ReadArgv, option: OpenCliOption): OpenCliOption =>
  isOwnFlag(read, option.name) ? { ...option, description: `${option.description} Only before the command words.` } : option

const wordLabel = ({ name, metadata }: OpenCliArgument): string => `${name}${repeatMark(metadata)}`

const argumentRow = (argument: OpenCliArgument): Row => ({
  label: bracketed(wordLabel(argument), argument.required),
  description: described(argument.description, argument.acceptedValues, argument.metadata),
})

const rowLines = ({ label, description }: Row, width: number): readonly string[] =>
  description.split('\n').map((line, index) => `  ${(index === 0 ? label : '').padEnd(width)}  ${line}`.trimEnd())

const section = (title: string, rows: readonly Row[]): readonly string[] => {
  if (rows.length === 0) return []
  const width = Math.max(...rows.map(row => row.label.length))
  return [[`${title}:`, ...rows.flatMap(row => rowLines(row, width))].join('\n')]
}

export const helpText = (template: OpenCliTemplate, words: readonly string[]): string => {
  const root = template.command
  const read = readArgv(root, words)
  const { path, command } = read
  const isRoot = path.length === 1
  const commands = shown(command.commands)
  const positionals = shown(command.arguments)
  const options = shown(command.options).filter(option => !isRoot || isOfRootCommand(option))
  const globals = shown(root.options).filter(option => !isOfRootCommand(option))
  const rootExits = root.metadata.flatMap(entry => (entry.name === 'root-command' ? [entry.value] : []))
  const exitCodes = isRoot ? rootExits.flat() : command.exitCodes
  const usage = [
    root.name,
    ...(globals.length > 0 ? ['[global options]'] : []),
    ...path.slice(1),
    ...(commands.length > 0 ? [isRoot && rootExits.length > 0 ? '[command]' : '<command>'] : []),
    '[options]',
    ...positionals.map(argument => (argument.required ? `<${wordLabel(argument)}>` : `[${wordLabel(argument)}]`)),
  ]
  return `${[
    `Usage: ${usage.join(' ')}`,
    command.description,
    ...section(
      'Commands',
      commands.map(child => ({ label: child.name, description: child.description })),
    ),
    ...section('Arguments', positionals.map(argumentRow)),
    ...section('Options', options.map(optionRow)),
    ...section('Global options', [...globals.map(option => optionRow(placed(read, option))), ...RUNTIME_ROWS]),
    ...section(
      'Environment',
      root.metadata.flatMap(entry => (entry.name === 'environment' ? [argumentRow(entry.value)] : [])),
    ),
    ...section(
      'Exit codes',
      exitCodes.map(({ code, description }) => ({ label: String(code), description })),
    ),
  ].join('\n\n')}\n`
}
