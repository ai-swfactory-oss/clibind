import type { CliMapping, CommandMapping, InputMapping } from './mapping'
import { nameIn } from './shape'

const OPENCLI_VERSION = '0.1'

interface OpenCliValue {
  readonly name: string
  readonly required: boolean
}

interface OpenCliArgument extends OpenCliValue {
  readonly description: string
}

interface OpenCliOption extends OpenCliArgument {
  readonly arguments: readonly OpenCliValue[]
}

interface OpenCliCommand {
  readonly name: string
  readonly description: string
  readonly options: readonly OpenCliOption[]
  readonly arguments: readonly OpenCliArgument[]
  readonly commands: readonly OpenCliCommand[]
}

const RUNTIME_EXITS: readonly (readonly [number, string])[] = [
  [0, 'success'],
  [1, 'failed'],
  [64, 'usage'],
  [141, 'broken-pipe'],
]

const optionsOf = (command: CommandMapping, input: InputMapping): readonly OpenCliOption[] => {
  switch (input.kind) {
    case 'positional':
      return []
    case 'option':
      return [
        {
          name: input.flag,
          description: input.description,
          required: true,
          arguments: [{ name: nameIn(command.input, input.field), required: true }],
        },
      ]
    case 'switch':
      return [{ name: input.flag, description: input.description, required: false, arguments: [] }]
  }
}

const argumentsOf = (command: CommandMapping, input: InputMapping): readonly OpenCliArgument[] =>
  input.kind === 'positional' ? [{ name: nameIn(command.input, input.field), description: input.description, required: true }] : []

const startsWith = (words: readonly string[], prefix: readonly string[]): boolean => prefix.every((word, index) => words[index] === word)

const commandsUnder = (mapping: CliMapping, path: readonly string[]): readonly OpenCliCommand[] => {
  const below = mapping.commands.filter(command => command.words.length > path.length && startsWith(command.words, path))
  const names = [...new Set(below.flatMap(command => command.words.slice(path.length, path.length + 1)))]
  return names.map(name => {
    const words = [...path, name]
    const command = below.find(candidate => candidate.words.length === words.length && startsWith(candidate.words, words))
    return {
      name,
      description: command?.description ?? mapping.groups[words.join(' ')] ?? '',
      options: command?.input.flatMap(input => optionsOf(command, input)) ?? [],
      arguments: command?.input.flatMap(input => argumentsOf(command, input)) ?? [],
      commands: commandsUnder(mapping, words),
    }
  })
}

const exitCodesOf = (mapping: CliMapping): readonly { readonly code: number; readonly description: string }[] => {
  const declared = mapping.commands.flatMap(command => Object.entries(command.exits).map(([kind, code]) => [code, kind] as const))
  const meanings = new Map<number, readonly string[]>()
  for (const [code, meaning] of [...RUNTIME_EXITS, ...declared]) {
    const known = meanings.get(code) ?? []
    if (!known.includes(meaning)) meanings.set(code, [...known, meaning])
  }
  return [...meanings].sort(([left], [right]) => left - right).map(([code, all]) => ({ code, description: all.join(', ') }))
}

export const openCliText = (mapping: CliMapping): string => {
  const document = {
    opencli: OPENCLI_VERSION,
    info: { title: mapping.name },
    command: {
      name: mapping.name,
      description: mapping.description,
      options: mapping.globals.map(
        (global): OpenCliOption => ({
          name: global.flag,
          description: `${global.description} Read from ${global.env} when absent.`,
          required: false,
          arguments: [{ name: nameIn(mapping.globals, global.field), required: true }],
        }),
      ),
      arguments: [],
      commands: commandsUnder(mapping, []),
      exitCodes: exitCodesOf(mapping),
    },
  }
  return `${JSON.stringify(document, null, 2)}\n`
}
