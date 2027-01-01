import type { CliData, CommandData, GlobalData, InputData } from './cli-data'
import { RUNTIME_FLAGS } from './runtime-flags'
import { takesDash } from './stdin-input'
import { flagsOf, switchFlagsOf } from './switch-flags'

const isRoot = ({ words }: CommandData): boolean => words.length === 0

const labelOf = (command: CommandData): string =>
  isRoot(command) ? 'the command with no words' : `the command '${command.words.join(' ')}'`

const repeated = (values: readonly string[]): readonly string[] => [
  ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
]

interface OwnedFlag {
  readonly flag: string
  readonly owner: string
}

const inputFlags = (input: InputData | GlobalData): readonly string[] => {
  switch (input.kind) {
    case 'positional':
    case 'repeated-positional':
    case 'environment':
    case 'stdin':
      return []
    case 'option':
    case 'repeated-option':
      return flagsOf(input)
    case 'switch':
      return switchFlagsOf(input)
  }
}

const ownedFlags = (inputs: readonly (InputData | GlobalData)[], kind: string): readonly OwnedFlag[] =>
  inputs.flatMap(input => inputFlags(input).map(flag => ({ flag, owner: `${kind} ${input.field.join('.')}` })))

const clashes = (flags: readonly OwnedFlag[]): readonly string[] =>
  flags.flatMap(({ flag, owner }, index) =>
    flags
      .slice(0, index)
      .filter(earlier => earlier.flag === flag)
      .slice(0, 1)
      .map(earlier => `the flag ${flag} for both ${earlier.owner} and ${owner}`),
  )

const flagIssues = (cli: CliData): readonly string[] => {
  const globals = ownedFlags(cli.globals, 'the global')
  const shared = [...globals, ...(cli.jsonSwitch.kind === 'absent' ? [] : [{ flag: cli.jsonSwitch.value.flag, owner: 'the json switch' }])]
  const commands = cli.commands.map(command => ({
    label: labelOf(command),
    flags: [...(isRoot(command) ? globals : []), ...ownedFlags(command.input, 'the input')],
  }))
  const all = [...new Set([...shared, ...commands.flatMap(({ flags }) => flags)].map(({ flag }) => flag))]
  return [
    ...all.filter(flag => RUNTIME_FLAGS.includes(flag)).map(flag => `the flag ${flag} belongs to the runtime`),
    ...clashes(shared).map(clash => `the globals use ${clash}`),
    ...commands.flatMap(({ label, flags }) => clashes(flags).map(clash => `${label} uses ${clash}`)),
  ]
}

const argumentIssues = (command: CommandData): readonly string[] =>
  repeated(command.arguments).map(name => `${labelOf(command)} names the argument ${name} twice`)

const orderIssues = (command: CommandData): readonly string[] => {
  const positionals = command.input.flatMap(input => (input.kind === 'positional' || input.kind === 'repeated-positional' ? [input] : []))
  const early = positionals.slice(0, -1).filter(({ kind }) => kind === 'repeated-positional')
  const listIssues = early.map(
    ({ field }) => `${labelOf(command)} takes the remaining words as ${field.join('.')}, which must be its last positional`,
  )
  const skipIssues = positionals.flatMap(({ field, presence }, index) => {
    if (presence.kind !== 'required') return []
    const skippable = positionals.slice(0, index).filter(earlier => earlier.presence.kind !== 'required')
    return skippable
      .slice(-1)
      .map(
        earlier => `${labelOf(command)} requires the positional ${field.join('.')} after ${earlier.field.join('.')}, which may be left out`,
      )
  })
  return [...listIssues, ...skipIssues]
}

const positionalIssues = (command: CommandData): readonly string[] =>
  command.input
    .filter(({ kind }) => isRoot(command) && (kind === 'positional' || kind === 'repeated-positional'))
    .map(({ field }) => `${labelOf(command)} takes the positional ${field.join('.')}, which a mistyped command would fill`)

const readsStdin = (input: InputData): boolean => input.kind === 'stdin' || (input.kind !== 'switch' && takesDash(input))

const stdinIssues = (command: CommandData): readonly string[] => {
  const whole = command.input.filter(({ kind }) => kind === 'stdin').slice(0, 1)
  return whole.flatMap(first =>
    command.input
      .filter(input => input !== first && readsStdin(input))
      .map(other => `${labelOf(command)} reads stdin for both ${first.field.join('.')} and ${other.field.join('.')}`),
  )
}

const groupsAbove = (command: CommandData): readonly string[] =>
  command.words.slice(1).map((_, index) => command.words.slice(0, index + 1).join(' '))

const groupIssues = (cli: CliData): readonly string[] => {
  const commands = cli.commands.map(command => command.words.join(' '))
  const needed = [...new Set(cli.commands.flatMap(groupsAbove))].filter(group => !commands.includes(group))
  const described = Object.keys(cli.groups)
  return [
    ...repeated(cli.commands.map(labelOf)).map(label => `${label} is declared twice`),
    ...needed.filter(group => !described.includes(group)).map(group => `the group '${group}' has no description`),
    ...described.filter(group => !needed.includes(group)).map(group => `the group '${group}' holds no command`),
  ]
}

export const cliIssues = (cli: CliData): readonly string[] => [
  ...flagIssues(cli),
  ...groupIssues(cli),
  ...cli.commands.flatMap(command => [
    ...argumentIssues(command),
    ...orderIssues(command),
    ...positionalIssues(command),
    ...stdinIssues(command),
  ]),
]
