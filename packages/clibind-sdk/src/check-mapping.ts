import { compactJson } from './json'
import type {
  CliMapping,
  CommandMapping,
  GlobalMapping,
  GlobalSwitchMapping,
  InputMapping,
  PresenceMapping,
  SwitchMapping,
  TypeMapping,
} from './mapping'
import { headOf, startsWith } from './path-segments'

const RUNTIME_FLAGS: readonly string[] = ['--help', '-h', '--version', '--opencli']

const LOWEST_CODE = 1

const HIGHEST_CODE = 125

interface Filled {
  readonly field: readonly string[]
}

interface Typed {
  readonly type: TypeMapping
  readonly presence: PresenceMapping
}

export const labelOf = (command: CommandMapping): string => `the command '${command.words.join(' ')}'`

export const inputLabelOf = (command: CommandMapping, input: InputMapping): string =>
  `the ${input.kind} ${input.kind === 'positional' ? input.field.join('.') : input.flag} of ${labelOf(command)}`

export const globalLabelOf = (global: GlobalMapping): string =>
  global.kind === 'environment' ? `the environment variable ${global.env}` : `the global ${global.kind} ${global.flag}`

const repeated = (values: readonly string[]): readonly string[] => [
  ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
]

const flagsOf = (input: InputMapping | GlobalMapping): readonly string[] => {
  switch (input.kind) {
    case 'positional':
    case 'environment':
      return []
    case 'option':
      return [input.flag]
    case 'switch':
      return input.negation.kind === 'flag' ? [input.flag, input.negation.flag] : [input.flag]
  }
}

const flagIssues = (mapping: CliMapping): readonly string[] => {
  const globals = mapping.globals.flatMap(flagsOf)
  const all = [...new Set([...globals, ...mapping.commands.flatMap(command => command.input.flatMap(flagsOf))])]
  return [
    ...all.filter(flag => RUNTIME_FLAGS.includes(flag)).map(flag => `the flag ${flag} belongs to the runtime`),
    ...repeated(globals).map(flag => `the global option ${flag} is declared twice`),
    ...mapping.commands.flatMap(command =>
      repeated([...new Set(globals), ...command.input.flatMap(flagsOf)]).map(
        flag => `${labelOf(command)} declares the flag ${flag}, which is taken`,
      ),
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

const takes = (type: TypeMapping, value: string | number): boolean =>
  typeof type === 'string' ? typeof value === type : typeof value === 'string' && type.values.includes(value)

const typeLabel = (type: TypeMapping): string =>
  typeof type === 'string' ? `a ${type}` : `one of its words ${type.values.map(compactJson).join(', ')}`

const defaultIssues = (label: string, { type, presence }: Typed): readonly string[] =>
  presence.kind === 'defaulted' && !takes(type, presence.value)
    ? [`${label} has the default ${compactJson(presence.value)}, which is not ${typeLabel(type)}`]
    : []

const switchIssues = (label: string, input: SwitchMapping | GlobalSwitchMapping): readonly string[] =>
  input.default && input.negation.kind === 'none' ? [`${label} is on by default and has no negation to turn it off`] : []

const valueIssues = (label: string, input: InputMapping | GlobalMapping): readonly string[] =>
  input.kind === 'switch' ? switchIssues(label, input) : defaultIssues(label, input)

const hiddenIssues = (command: CommandMapping): readonly string[] =>
  command.input
    .filter(input => input.hidden && input.kind !== 'switch' && input.presence.kind === 'required')
    .map(input => `${inputLabelOf(command, input)} is required, so it cannot be hidden`)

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
    ...command.input.flatMap(input => valueIssues(inputLabelOf(command, input), input)),
    ...hiddenIssues(command),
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
  ...mapping.globals.flatMap(global => valueIssues(globalLabelOf(global), global)),
  ...mapping.commands.flatMap(commandIssues),
]
