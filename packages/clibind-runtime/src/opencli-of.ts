import type { CliData, CommandData, GlobalData, InputData } from './cli-data'
import type { SwitchInput } from './command'
import type { GlobalSwitchInput } from './globals'
import { nameIn } from './name-in'
import type {
  OpenCliArgument,
  OpenCliCommand,
  OpenCliExitCode,
  OpenCliMetadata,
  OpenCliOption,
  OpenCliRootExits,
  OpenCliSetting,
  OpenCliTemplate,
} from './opencli'
import { ROOT_COMMAND } from './root-command'
import { type PathOrStdinType, type StdinFormat, takesDash } from './stdin-input'
import type { InputType, TypedInput } from './typed-value'

const startsWith = (segments: readonly string[], prefix: readonly string[]): boolean =>
  prefix.every((segment, index) => segments[index] === segment)

const OPENCLI_VERSION = '0.1'

interface ExitMeaning {
  readonly code: number
  readonly meaning: string
}

const RUNTIME_EXITS: readonly ExitMeaning[] = [
  { code: 0, meaning: 'success' },
  { code: 1, meaning: 'failed' },
  { code: 130, meaning: 'interrupted' },
  { code: 141, meaning: 'broken-pipe' },
  { code: 143, meaning: 'terminated' },
]

const UNMATCHED: ExitMeaning = { code: 64, meaning: 'usage' }

const meaningsOf = ({ exits, resultExits, usageExit, defectExit }: CommandData): readonly ExitMeaning[] => [
  ...Object.entries(exits).map(([kind, code]): ExitMeaning => ({ code, meaning: kind })),
  ...resultExits.map(({ code, description }): ExitMeaning => ({ code, meaning: description })),
  { code: usageExit, meaning: 'usage' },
  { code: defectExit, meaning: defectExit === 1 ? 'failed' : 'defect' },
]

const metadataOf = (presence: TypedInput['presence']): readonly OpenCliMetadata[] =>
  presence.kind === 'defaulted' ? [{ name: 'default', value: presence.value }] : []

const switchMetadataOf = (input: SwitchInput | GlobalSwitchInput): readonly OpenCliMetadata[] => [
  ...(input.negation.kind === 'flag' ? [{ name: 'negation', value: input.negation.flag }] : []),
  ...(input.default ? [{ name: 'default', value: true }] : []),
]

const REPEATABLE: readonly OpenCliMetadata[] = [{ name: 'repeatable', value: true }]

const acceptedValuesOf = (type: InputType | PathOrStdinType): readonly string[] =>
  typeof type === 'string' || type.kind === 'path-or-stdin' ? [] : type.values

interface FromVariables {
  readonly description: string
  readonly env: readonly string[]
}

const readFrom = ({ description, env }: FromVariables): string =>
  env.length === 0 ? description : `${description} Read from ${env.join(', then ')} when absent.`

interface Worded {
  readonly type: InputType | PathOrStdinType
  readonly description: string
}

const wordedOf = ({ type, description }: Worded): string => (takesDash({ type }) ? `${description} Use - to read stdin.` : description)

const optionsOf = (command: CommandData, input: InputData): readonly OpenCliOption[] => {
  switch (input.kind) {
    case 'positional':
    case 'repeated-positional':
    case 'stdin':
      return []
    case 'option':
      return [
        {
          name: input.flag,
          aliases: input.aliases,
          description: readFrom({ description: wordedOf(input), env: input.env }),
          hidden: input.hidden,
          required: input.presence.kind === 'required' && input.env.length === 0,
          arguments: [{ name: nameIn(command.input, input.field), required: true, acceptedValues: acceptedValuesOf(input.type) }],
          metadata: metadataOf(input.presence),
        },
      ]
    case 'repeated-option':
      return [
        {
          name: input.flag,
          aliases: input.aliases,
          description: wordedOf(input),
          hidden: input.hidden,
          required: input.presence.kind === 'required',
          arguments: [{ name: nameIn(command.input, input.field), required: true, acceptedValues: acceptedValuesOf(input.type) }],
          metadata: REPEATABLE,
        },
      ]
    case 'switch':
      return [
        {
          name: input.flag,
          aliases: input.aliases,
          description: input.description,
          hidden: input.hidden,
          required: false,
          arguments: [],
          metadata: switchMetadataOf(input),
        },
      ]
  }
}

const argumentsOf = (command: CommandData, input: InputData): readonly OpenCliArgument[] =>
  input.kind === 'positional' || input.kind === 'repeated-positional'
    ? [
        {
          name: nameIn(command.input, input.field),
          description: wordedOf(input),
          hidden: input.hidden,
          required: input.presence.kind === 'required',
          acceptedValues: acceptedValuesOf(input.type),
          metadata: input.kind === 'positional' ? metadataOf(input.presence) : REPEATABLE,
        },
      ]
    : []

const groupDescription = (cli: CliData, words: readonly string[]): string =>
  Object.entries(cli.groups)
    .filter(([group]) => group === words.join(' '))
    .map(([, description]) => description)
    .join('')

const READS: Readonly<Record<StdinFormat, string>> = { text: 'Reads stdin', json: 'Reads stdin as JSON' }

const descriptionOf = ({ description, input, needsTerminal }: CommandData): string =>
  [
    description,
    ...input.flatMap(read => (read.kind === 'stdin' ? [`${READS[read.format]}: ${read.description}`] : [])),
    ...(needsTerminal ? ['Needs a terminal.'] : []),
  ].join(' ')

const exitCodesOf = (declared: readonly ExitMeaning[]): readonly OpenCliExitCode[] => {
  const exits = [...RUNTIME_EXITS, ...declared]
  return [...new Set(exits.map(exit => exit.code))]
    .sort((left, right) => left - right)
    .map(code => ({
      code,
      description: [...new Set(exits.filter(exit => exit.code === code).map(exit => exit.meaning))].join(', '),
    }))
}

const commandsUnder = (cli: CliData, path: readonly string[]): readonly OpenCliCommand[] => {
  const below = cli.commands.filter(command => command.words.length > path.length && startsWith(command.words, path))
  const names = [...new Set(below.flatMap(command => command.words.slice(path.length, path.length + 1)))]
  return names.map(name => {
    const words = [...path, name]
    const within = below.filter(command => startsWith(command.words, words))
    const own = within.filter(command => command.words.length === words.length)
    const isGroup = own.length === 0
    return {
      name,
      description: isGroup ? groupDescription(cli, words) : own.map(descriptionOf).join(''),
      hidden: (isGroup ? within : own).every(command => command.hidden),
      options: own.flatMap(command => command.input.flatMap(input => optionsOf(command, input))),
      arguments: own.flatMap(command => command.input.flatMap(input => argumentsOf(command, input))),
      commands: commandsUnder(cli, words),
      exitCodes: isGroup ? [] : exitCodesOf(own.flatMap(meaningsOf)),
    }
  })
}

const globalOptionOf = (globals: readonly GlobalData[], global: GlobalData): readonly OpenCliOption[] => {
  switch (global.kind) {
    case 'option':
      return [
        {
          name: global.flag,
          aliases: global.aliases,
          description: readFrom(global),
          hidden: false,
          required: global.presence.kind === 'required' && global.env.length === 0,
          arguments: [{ name: nameIn(globals, global.field), required: true, acceptedValues: acceptedValuesOf(global.type) }],
          metadata: metadataOf(global.presence),
        },
      ]
    case 'switch':
      return [
        {
          name: global.flag,
          aliases: global.aliases,
          description: readFrom(global),
          hidden: false,
          required: false,
          arguments: [],
          metadata: switchMetadataOf(global),
        },
      ]
    case 'environment':
      return []
  }
}

const globalOptionsOf = ({ globals, jsonSwitch }: CliData): readonly OpenCliOption[] => [
  ...globals.flatMap(global => globalOptionOf(globals, global)),
  ...(jsonSwitch.kind === 'absent'
    ? []
    : [
        {
          name: jsonSwitch.value.flag,
          aliases: [],
          description: jsonSwitch.value.description,
          hidden: false,
          required: false,
          arguments: [],
          metadata: [],
        },
      ]),
]

const settingsOf = ({ globals }: CliData): readonly OpenCliSetting[] =>
  globals.flatMap(global =>
    global.kind === 'environment'
      ? [
          {
            name: global.kind,
            value: {
              name: global.env.slice(0, 1).join(''),
              description: readFrom({ description: global.description, env: global.env.slice(1) }),
              hidden: false,
              required: global.presence.kind === 'required',
              acceptedValues: acceptedValuesOf(global.type),
              metadata: metadataOf(global.presence),
            },
          },
        ]
      : [],
  )

const rootOptionsOf = (root: readonly CommandData[]): readonly OpenCliOption[] =>
  root
    .flatMap(command => command.input.flatMap(input => optionsOf(command, input)).map(option => ({ command, option })))
    .map(({ command, option }) => ({
      ...option,
      hidden: option.hidden || command.hidden,
      metadata: [...option.metadata, { name: ROOT_COMMAND, value: true }],
    }))

const rootDescriptionOf = ({ description }: CliData, root: readonly CommandData[]): string =>
  [description, ...root.filter(command => !command.hidden).map(command => `With no command: ${descriptionOf(command)}`)].join('\n\n')

const rootExitsOf = (root: readonly CommandData[]): readonly OpenCliRootExits[] =>
  root.filter(command => !command.hidden).map(command => ({ name: ROOT_COMMAND, value: exitCodesOf(meaningsOf(command)) }))

export const openCliOf = (cli: CliData): OpenCliTemplate => {
  const root = cli.commands.filter(command => command.words.length === 0)
  return {
    opencli: OPENCLI_VERSION,
    info: { title: cli.name },
    command: {
      name: cli.name,
      description: rootDescriptionOf(cli, root),
      hidden: false,
      options: [...rootOptionsOf(root), ...globalOptionsOf(cli)],
      arguments: [],
      commands: commandsUnder(cli, []),
      exitCodes: exitCodesOf([UNMATCHED, ...cli.commands.flatMap(meaningsOf)]),
      metadata: [...settingsOf(cli), ...rootExitsOf(root)],
    },
  }
}
