import { compactJson } from './json'
import type { CliMapping, CommandMapping, PresenceMapping, ScalarType } from './mapping'
import { headOf, startsWith } from './path-segments'

const RUNTIME_FLAGS: readonly string[] = ['--help', '-h', '--version', '--opencli']

const LOWEST_CODE = 1

const HIGHEST_CODE = 125

interface Filled {
  readonly field: readonly string[]
}

interface Typed {
  readonly type: ScalarType
  readonly presence: PresenceMapping
}

export const labelOf = (command: CommandMapping): string => `the command '${command.words.join(' ')}'`

const repeated = (values: readonly string[]): readonly string[] => [
  ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
]

const flagsOf = (command: CommandMapping): readonly string[] =>
  command.input.flatMap(input => (input.kind === 'positional' ? [] : [input.flag]))

const flagIssues = (mapping: CliMapping): readonly string[] => {
  const globals = mapping.globals.map(global => global.flag)
  const all = [...new Set([...globals, ...mapping.commands.flatMap(flagsOf)])]
  return [
    ...all.filter(flag => RUNTIME_FLAGS.includes(flag)).map(flag => `the flag ${flag} belongs to the runtime`),
    ...repeated(globals).map(flag => `the global option ${flag} is declared twice`),
    ...mapping.commands.flatMap(command =>
      repeated([...new Set(globals), ...flagsOf(command)]).map(flag => `${labelOf(command)} declares the flag ${flag}, which is taken`),
    ),
  ]
}

const overlapIssues = (label: string, fills: readonly Filled[]): readonly string[] =>
  fills
    .filter((fill, index) => fills.some((other, at) => at !== index && startsWith(other.field, fill.field)))
    .map(fill => `${label} fills the field ${fill.field.join('.')} more than once`)

const argumentIssues = (command: CommandMapping, fills: readonly Filled[]): readonly string[] => {
  const names = command.arguments
  if (names.length === 0) return []
  return [
    ...repeated(names).map(name => `${labelOf(command)} names the argument ${name} twice`),
    ...fills
      .filter(fill => !names.includes(headOf(fill.field)))
      .map(fill => `${labelOf(command)} fills the field ${fill.field.join('.')}, which is in none of its arguments ${names.join(', ')}`),
  ]
}

const exitIssues = (command: CommandMapping): readonly string[] =>
  Object.entries(command.exits)
    .filter(([, code]) => !Number.isInteger(code) || code < LOWEST_CODE || code > HIGHEST_CODE)
    .map(
      ([kind, code]) =>
        `${labelOf(command)} exits ${String(code)} for the failure ${kind}: a code is an integer from ${String(LOWEST_CODE)} to ${String(HIGHEST_CODE)}`,
    )

const defaultIssues = (label: string, { type, presence }: Typed): readonly string[] =>
  presence.kind === 'defaulted' && typeof presence.value !== type
    ? [`${label} has the default ${compactJson(presence.value)}, which is not a ${type}`]
    : []

const inputDefaultIssues = (command: CommandMapping): readonly string[] =>
  command.input.flatMap(input => {
    switch (input.kind) {
      case 'positional':
        return defaultIssues(`the positional ${input.field.join('.')} of ${labelOf(command)}`, input)
      case 'option':
        return defaultIssues(`the option ${input.flag} of ${labelOf(command)}`, input)
      case 'switch':
        return []
    }
  })

const orderIssues = (command: CommandMapping): readonly string[] => {
  const positionals = command.input.flatMap(input => (input.kind === 'positional' ? [input] : []))
  return positionals.flatMap(({ field, presence }, index) => {
    if (presence.kind !== 'required') return []
    const skippable = positionals.slice(0, index).filter(earlier => earlier.presence.kind !== 'required')
    return skippable
      .slice(-1)
      .map(
        earlier => `${labelOf(command)} requires the positional ${field.join('.')} after ${earlier.field.join('.')}, which may be left out`,
      )
  })
}

const commandIssues = (command: CommandMapping): readonly string[] => {
  const fills = [...command.input, ...command.constants]
  return [
    ...overlapIssues(labelOf(command), fills),
    ...argumentIssues(command, fills),
    ...inputDefaultIssues(command),
    ...orderIssues(command),
    ...exitIssues(command),
  ]
}

const groupsAbove = (command: CommandMapping): readonly string[] =>
  command.words.slice(1).map((_, index) => command.words.slice(0, index + 1).join(' '))

const groupIssues = (mapping: CliMapping): readonly string[] => {
  const commands = mapping.commands.map(command => command.words.join(' '))
  const needed = [...new Set(mapping.commands.flatMap(groupsAbove))].filter(group => !commands.includes(group))
  const described = Object.keys(mapping.groups)
  return [
    ...repeated(commands).map(words => `the command '${words}' is declared twice`),
    ...needed.filter(group => !described.includes(group)).map(group => `the group '${group}' has no description`),
    ...described.filter(group => !needed.includes(group)).map(group => `the group '${group}' holds no command`),
  ]
}

export const mappingIssues = (mapping: CliMapping): readonly string[] => [
  ...flagIssues(mapping),
  ...groupIssues(mapping),
  ...overlapIssues('the global options', mapping.globals),
  ...mapping.globals.flatMap(global => defaultIssues(`the global option ${global.flag}`, global)),
  ...mapping.commands.flatMap(commandIssues),
]
