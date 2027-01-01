import type { ConstantData, GlobalData, InputData } from './cli-data'
import { type Field, type PlacedField, readField, type StdinField } from './field-schema'
import { isField } from './is-field'
import { type DataObject, type Leaf, leavesOf } from './json-tree'
import { checked, joined, type Read } from './read-issues'

const POSITION = /^\d+$/

interface PlacedInput {
  readonly position: number
  readonly input: InputData
}

interface NamedField {
  readonly key: string
  readonly path: readonly string[]
  readonly field: Field
}

export interface ReadInput {
  readonly arguments: readonly string[]
  readonly input: readonly InputData[]
  readonly constants: readonly ConstantData[]
}

const keyOf = (path: readonly string[]): string => path.slice(0, 1).join('')

const hasOnlyAliases = ({ flag, aliases }: PlacedField): boolean => flag === '' && aliases.length > 0

const isPlaced = (field: Field): field is PlacedField => field.kind !== 'constant' && field.kind !== 'stdin'

const placeIssues = (path: readonly string[], isArgument: boolean, field: Field): readonly string[] =>
  !isPlaced(field)
    ? []
    : checked(path, [
        [hasOnlyAliases(field), 'Only an input with a flag has aliases'],
        [field.env.length > 0 && (field.kind !== 'typed' || field.flag === ''), 'Only an option of a command is read from the environment'],
        [(field.flag === '') === (field.position === 0), 'An input has either a flag or a position'],
        [field.kind === 'switch' && field.position !== 0, 'A switch has a flag'],
        [isArgument && field.name === '', 'An input that is a whole argument needs a name'],
        [!isArgument && field.name !== '', 'Only an input that is a whole argument has a name'],
      ])

const inputOf = (path: readonly string[], field: PlacedField | StdinField): PlacedInput => {
  if (field.kind === 'stdin')
    return { position: 0, input: { kind: 'stdin', format: field.format, field: path, description: field.description, hidden: false } }
  const { flag, aliases, position, env, description, hidden } = field
  const described = { field: path, description, hidden }
  if (field.kind === 'switch')
    return { position, input: { kind: 'switch', flag, aliases, default: field.default, negation: field.negation, ...described } }
  if (field.kind === 'list' || (field.kind === 'path-or-stdin' && field.isList))
    return position === 0
      ? { position, input: { kind: 'repeated-option', flag, aliases, ...field.input, ...described } }
      : { position, input: { kind: 'repeated-positional', ...field.input, ...described } }
  return position === 0
    ? { position, input: { kind: 'option', flag, aliases, env, ...field.input, ...described } }
    : { position, input: { kind: 'positional', ...field.input, ...described } }
}

const isInOrder = (positions: readonly number[], first: number): boolean => positions.every((position, index) => position === index + first)

const isArgumentList = (input: DataObject): boolean =>
  Object.keys(input).length > 0 && Object.keys(input).every(name => POSITION.test(name))

const namedOf = (isArgument: boolean, leaf: Leaf, field: Field): NamedField => {
  const named = isArgument && isPlaced(field) && field.name !== '' ? [field.name] : leaf.path
  return { key: keyOf(leaf.path), path: named, field }
}

const inputDataOf = (fields: readonly NamedField[], isList: boolean): ReadInput => {
  const inputs = fields.flatMap(({ field, path }) => (field.kind === 'constant' ? [] : [inputOf(path, field)]))
  const positionals = inputs.filter(({ position }) => position > 0).sort((left, right) => left.position - right.position)
  return {
    arguments: isList ? Object.values(Object.fromEntries(fields.map(({ key, path }) => [key, keyOf(path)]))) : [],
    input: [...positionals, ...inputs.filter(({ position }) => position === 0)].map(({ input }) => input),
    constants: fields.flatMap(({ field, path }) => (field.kind === 'constant' ? [{ field: path, value: field.value }] : [])),
  }
}

const positionsOf = (fields: readonly NamedField[]): readonly number[] =>
  fields.flatMap(({ field }) => (!isPlaced(field) || field.position === 0 ? [] : [field.position])).sort((left, right) => left - right)

export const readInput = (path: readonly string[], input: DataObject): Read<ReadInput> => {
  const isList = isArgumentList(input)
  const { items, issues } = joined(
    leavesOf(input, isField).map((leaf): Read<NamedField> => {
      const read = readField([...path, ...leaf.path], leaf.value)
      const isArgument = isList && leaf.path.length === 1
      const place = [...path, ...leaf.path]
      return {
        items: read.items.map(field => namedOf(isArgument, leaf, field)),
        issues: [...read.issues, ...read.items.flatMap(field => placeIssues(place, isArgument, field))],
      }
    }),
  )
  const order = checked(path, [
    [issues.length === 0 && !isInOrder(positionsOf(items), 1), 'The positions run from 1, each used once'],
    [isList && !isInOrder(Object.keys(input).map(Number), 0), 'The arguments run from 0, each used once'],
  ])
  return { items: [inputDataOf(items, isList)], issues: [...issues, ...order] }
}

const globalOf = (path: readonly string[], field: Field): Read<GlobalData> => {
  if (field.kind === 'constant') return { items: [], issues: checked(path, [[true, 'A global is not a constant']]) }
  if (field.kind === 'stdin' || field.kind === 'path-or-stdin')
    return { items: [], issues: checked(path, [[true, 'A global is not read from stdin']]) }
  if (field.kind === 'list') return { items: [], issues: checked(path, [[true, 'A global is not a list']]) }
  const { flag, aliases, env, description } = field
  const described = { env, field: path.slice(1), description }
  const issues = checked(path, [
    [hasOnlyAliases(field), 'Only a global with a flag has aliases'],
    [field.kind !== 'switch' && flag === '' && env.length === 0, 'A global has a flag or an environment variable'],
    [field.position !== 0, 'A global has no position'],
    [field.hidden, 'A global cannot be hidden'],
    [field.name !== '', 'A global has no name of its own'],
    [field.kind === 'switch' && flag === '', 'A switch has a flag'],
  ])
  if (field.kind === 'switch')
    return { items: [{ kind: 'switch', flag, aliases, default: field.default, negation: field.negation, ...described }], issues }
  return {
    items: [
      flag === '' ? { kind: 'environment', ...field.input, ...described } : { kind: 'option', flag, aliases, ...field.input, ...described },
    ],
    issues,
  }
}

export const readGlobals = (globals: DataObject): Read<GlobalData> =>
  joined(
    leavesOf(globals, isField).map(leaf => {
      const read = readField(['globals', ...leaf.path], leaf.value)
      const fields = joined(read.items.map(field => globalOf(['globals', ...leaf.path], field)))
      return { items: fields.items, issues: [...read.issues, ...fields.issues] }
    }),
  )
