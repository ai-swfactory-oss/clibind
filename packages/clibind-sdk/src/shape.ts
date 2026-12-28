import type { Expression } from '@ai-swfactory-oss/typescript-source'

import type { CommandMapping, ConstantMapping, GlobalMapping, InputMapping } from './mapping'

interface Fill {
  readonly path: readonly string[]
  readonly value: Expression
  readonly type: string
}

export type Shape =
  | { readonly kind: 'value'; readonly value: Expression; readonly type: string }
  | { readonly kind: 'object'; readonly members: readonly ShapeMember[] }

interface ShapeMember {
  readonly name: string
  readonly shape: Shape
}

const under = (fills: readonly Fill[], name: string): readonly Fill[] =>
  fills.filter(fill => fill.path[0] === name).map(fill => ({ ...fill, path: fill.path.slice(1) }))

const shapeOf = (fills: readonly Fill[]): Shape => {
  const [first] = fills
  if (first?.path.length === 0) return { kind: 'value', value: first.value, type: first.type }
  const names = [...new Set(fills.flatMap(fill => fill.path.slice(0, 1)))]
  return { kind: 'object', members: names.map(name => ({ name, shape: shapeOf(under(fills, name)) })) }
}

export const shapeExpression = (shape: Shape): Expression =>
  shape.kind === 'value'
    ? shape.value
    : {
        kind: 'record',
        layout: 'inline',
        entries: shape.members.map(member => ({ key: member.name, value: shapeExpression(member.shape) })),
      }

export const shapeType = (shape: Shape): string =>
  shape.kind === 'value'
    ? shape.type
    : `{ ${shape.members.map(member => `readonly ${member.name}: ${shapeType(member.shape)}`).join('; ')} }`

const capitalised = (name: string): string => `${name.slice(0, 1).toUpperCase()}${name.slice(1)}`

const joinedName = (field: readonly string[]): string =>
  field.map((segment, index) => (index === 0 ? segment : capitalised(segment))).join('')

export const nameIn = (all: readonly { readonly field: readonly string[] }[], field: readonly string[]): string => {
  const last = field.at(-1) ?? ''
  return all.filter(other => other.field.at(-1) === last).length > 1 ? joinedName(field) : last
}

export const inputTypeOf = (input: InputMapping): string => (input.kind === 'switch' ? 'boolean' : input.type)

const readFrom = (source: string, name: string): Expression => ({
  kind: 'member',
  object: { kind: 'identifier', name: source },
  property: name,
})

const constantFill = (constant: ConstantMapping): Fill => ({
  path: constant.field,
  value: { kind: 'data', value: constant.value },
  type: JSON.stringify(constant.value),
})

export const argumentShapes = (command: CommandMapping): readonly Shape[] => {
  const fills = [
    ...command.input.map(
      (input): Fill => ({
        path: input.field,
        value: readFrom('input', nameIn(command.input, input.field)),
        type: inputTypeOf(input),
      }),
    ),
    ...command.constants.map(constantFill),
  ]
  if (command.arguments !== undefined) return command.arguments.map(name => shapeOf(under(fills, name)))
  return fills.length === 0 ? [] : [shapeOf(fills)]
}

export const configShape = (globals: readonly GlobalMapping[]): Shape =>
  shapeOf(globals.map(global => ({ path: global.field, value: readFrom('config', nameIn(globals, global.field)), type: global.type })))
