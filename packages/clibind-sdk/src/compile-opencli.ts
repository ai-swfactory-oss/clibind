import type { DataValue } from '@ai-swfactory-oss/typescript-source'

import { jsonDocument } from './json'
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
import { startsWith } from './path-segments'
import { nameIn } from './shape'

const OPENCLI_VERSION = '0.1'

interface ExitMeaning {
  readonly code: number
  readonly meaning: string
}

const RUNTIME_EXITS: readonly ExitMeaning[] = [
  { code: 0, meaning: 'success' },
  { code: 1, meaning: 'failed' },
  { code: 64, meaning: 'usage' },
  { code: 141, meaning: 'broken-pipe' },
]

const metadataOf = (presence: PresenceMapping): readonly DataValue[] =>
  presence.kind === 'defaulted' ? [{ name: 'default', value: presence.value }] : []

const switchMetadataOf = (input: SwitchMapping | GlobalSwitchMapping): readonly DataValue[] => [
  ...(input.negation.kind === 'flag' ? [{ name: 'negation', value: input.negation.flag }] : []),
  ...(input.default ? [{ name: 'default', value: true }] : []),
]

const acceptedValuesOf = (type: TypeMapping): readonly string[] => (typeof type === 'string' ? [] : type.values)

const optionsOf = (command: CommandMapping, input: InputMapping): readonly DataValue[] => {
  switch (input.kind) {
    case 'positional':
      return []
    case 'option':
      return [
        {
          name: input.flag,
          description: input.description,
          hidden: input.hidden,
          required: input.presence.kind === 'required',
          arguments: [{ name: nameIn(command.input, input.field), required: true, acceptedValues: acceptedValuesOf(input.type) }],
          metadata: metadataOf(input.presence),
        },
      ]
    case 'switch':
      return [
        {
          name: input.flag,
          description: input.description,
          hidden: input.hidden,
          required: false,
          arguments: [],
          metadata: switchMetadataOf(input),
        },
      ]
  }
}

const argumentsOf = (command: CommandMapping, input: InputMapping): readonly DataValue[] =>
  input.kind === 'positional'
    ? [
        {
          name: nameIn(command.input, input.field),
          description: input.description,
          hidden: input.hidden,
          required: input.presence.kind === 'required',
          acceptedValues: acceptedValuesOf(input.type),
          metadata: metadataOf(input.presence),
        },
      ]
    : []

const groupDescription = (mapping: CliMapping, words: readonly string[]): string =>
  Object.entries(mapping.groups)
    .filter(([group]) => group === words.join(' '))
    .map(([, description]) => description)
    .join('')

const exitCodesOf = (commands: readonly CommandMapping[]): readonly DataValue[] => {
  const declared = commands.flatMap(command => Object.entries(command.exits).map(([kind, code]): ExitMeaning => ({ code, meaning: kind })))
  const exits = [...RUNTIME_EXITS, ...declared]
  return [...new Set(exits.map(exit => exit.code))]
    .sort((left, right) => left - right)
    .map(code => ({
      code,
      description: [...new Set(exits.filter(exit => exit.code === code).map(exit => exit.meaning))].join(', '),
    }))
}

const commandsUnder = (mapping: CliMapping, path: readonly string[]): readonly DataValue[] => {
  const below = mapping.commands.filter(command => command.words.length > path.length && startsWith(command.words, path))
  const names = [...new Set(below.flatMap(command => command.words.slice(path.length, path.length + 1)))]
  return names.map(name => {
    const words = [...path, name]
    const within = below.filter(command => startsWith(command.words, words))
    const own = within.filter(command => command.words.length === words.length)
    const isGroup = own.length === 0
    return {
      name,
      description: isGroup ? groupDescription(mapping, words) : own.map(command => command.description).join(''),
      hidden: (isGroup ? within : own).every(command => command.hidden),
      options: own.flatMap(command => command.input.flatMap(input => optionsOf(command, input))),
      arguments: own.flatMap(command => command.input.flatMap(input => argumentsOf(command, input))),
      commands: commandsUnder(mapping, words),
      exitCodes: isGroup ? [] : exitCodesOf(own),
    }
  })
}

const globalOptionOf = (globals: readonly GlobalMapping[], global: GlobalMapping): readonly DataValue[] => {
  switch (global.kind) {
    case 'option':
      return [
        {
          name: global.flag,
          description: `${global.description} Read from ${global.env} when absent.`,
          hidden: false,
          required: false,
          arguments: [{ name: nameIn(globals, global.field), required: true, acceptedValues: acceptedValuesOf(global.type) }],
          metadata: metadataOf(global.presence),
        },
      ]
    case 'switch':
      return [
        {
          name: global.flag,
          description: `${global.description} Read from ${global.env} when absent.`,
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

const globalOptionsOf = ({ globals }: CliMapping): readonly DataValue[] => globals.flatMap(global => globalOptionOf(globals, global))

const settingsOf = ({ globals }: CliMapping): readonly DataValue[] =>
  globals.flatMap(global =>
    global.kind === 'environment'
      ? [
          {
            name: global.kind,
            value: {
              name: global.env,
              description: global.description,
              hidden: false,
              required: global.presence.kind === 'required',
              acceptedValues: acceptedValuesOf(global.type),
              metadata: metadataOf(global.presence),
            },
          },
        ]
      : [],
  )

export const openCliText = (mapping: CliMapping): string =>
  jsonDocument({
    opencli: OPENCLI_VERSION,
    info: { title: mapping.name },
    command: {
      name: mapping.name,
      description: mapping.description,
      hidden: false,
      options: globalOptionsOf(mapping),
      arguments: [],
      commands: commandsUnder(mapping, []),
      exitCodes: exitCodesOf(mapping.commands),
      metadata: settingsOf(mapping),
    },
  })
