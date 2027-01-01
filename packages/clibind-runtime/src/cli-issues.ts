import type { CliData, CommandData, GlobalData, InputData } from './cli-data'
import { switchFlagsOf } from './switch-flags'

const RUNTIME_FLAGS: readonly string[] = ['--help', '-h', '--version', '--opencli']

const labelOf = (command: CommandData): string => `the command '${command.words.join(' ')}'`

const repeated = (values: readonly string[]): readonly string[] => [
  ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
]

const flagsOf = (input: InputData | GlobalData): readonly string[] => {
  switch (input.kind) {
    case 'positional':
    case 'environment':
      return []
    case 'option':
      return [input.flag]
    case 'switch':
      return switchFlagsOf(input)
  }
}

const flagIssues = (cli: CliData): readonly string[] => {
  const globals = [...cli.globals.flatMap(flagsOf), ...(cli.jsonSwitch.kind === 'absent' ? [] : [cli.jsonSwitch.value.flag])]
  const all = [...new Set([...globals, ...cli.commands.flatMap(command => command.input.flatMap(flagsOf))])]
  return [
    ...all.filter(flag => RUNTIME_FLAGS.includes(flag)).map(flag => `the flag ${flag} belongs to the runtime`),
    ...repeated(globals).map(flag => `the global option ${flag} is declared twice`),
    ...cli.commands.flatMap(command =>
      repeated([...new Set(globals), ...command.input.flatMap(flagsOf)]).map(
        flag => `${labelOf(command)} declares the flag ${flag}, which is taken`,
      ),
    ),
  ]
}

const argumentIssues = (command: CommandData): readonly string[] =>
  repeated(command.arguments).map(name => `${labelOf(command)} names the argument ${name} twice`)

const orderIssues = (command: CommandData): readonly string[] => {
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

const groupsAbove = (command: CommandData): readonly string[] =>
  command.words.slice(1).map((_, index) => command.words.slice(0, index + 1).join(' '))

const groupIssues = (cli: CliData): readonly string[] => {
  const commands = cli.commands.map(command => command.words.join(' '))
  const needed = [...new Set(cli.commands.flatMap(groupsAbove))].filter(group => !commands.includes(group))
  const described = Object.keys(cli.groups)
  return [
    ...repeated(commands).map(words => `the command '${words}' is declared twice`),
    ...needed.filter(group => !described.includes(group)).map(group => `the group '${group}' has no description`),
    ...described.filter(group => !needed.includes(group)).map(group => `the group '${group}' holds no command`),
  ]
}

export const cliIssues = (cli: CliData): readonly string[] => [
  ...flagIssues(cli),
  ...groupIssues(cli),
  ...cli.commands.flatMap(command => [...argumentIssues(command), ...orderIssues(command)]),
]
