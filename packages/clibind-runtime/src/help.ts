import type { OpenCliCommand, OpenCliOption, OpenCliTemplate } from './opencli'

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

const matchedFrom = (matched: Matched, valued: ReadonlySet<string>, words: readonly string[]): Matched => {
  const [word, ...rest] = words
  if (word === undefined) return matched
  if (valued.has(word)) return matchedFrom(matched, valued, rest.slice(1))
  if (word.startsWith('-')) return matchedFrom(matched, valued, rest)
  const child = matched.command.commands.find(candidate => candidate.name === word)
  return child === undefined ? matched : matchedFrom({ path: [...matched.path, word], command: child }, valued, rest)
}

const optionRow = (option: OpenCliOption): Row => ({
  label: [option.name, ...option.arguments.map(value => `<${value.name}>`)].join(' '),
  description: option.description,
})

const section = (title: string, rows: readonly Row[]): readonly string[] => {
  if (rows.length === 0) return []
  const width = Math.max(...rows.map(row => row.label.length))
  return [[`${title}:`, ...rows.map(row => `  ${row.label.padEnd(width)}  ${row.description}`)].join('\n')]
}

export const helpText = (template: OpenCliTemplate, words: readonly string[]): string => {
  const root = template.command
  const valued = new Set(root.options.filter(option => option.arguments.length > 0).map(option => option.name))
  const { path, command } = matchedFrom({ path: [root.name], command: root }, valued, words)
  const usage = [
    ...path,
    ...(command.commands.length > 0 ? ['<command>'] : []),
    '[options]',
    ...command.arguments.map(argument => `<${argument.name}>`),
  ]
  return `${[
    `Usage: ${usage.join(' ')}`,
    command.description,
    ...section(
      'Commands',
      command.commands.map(child => ({ label: child.name, description: child.description })),
    ),
    ...section(
      'Arguments',
      command.arguments.map(argument => ({ label: argument.name, description: argument.description })),
    ),
    ...section('Options', path.length > 1 ? command.options.map(optionRow) : []),
    ...section('Global options', [...root.options.map(optionRow), ...RUNTIME_ROWS]),
  ].join('\n\n')}\n`
}
