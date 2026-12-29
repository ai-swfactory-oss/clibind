import type { DataValue, Expression } from '@ai-swfactory-oss/typescript-source'

import { compactJson, isList, isScalar } from './json'
import type { CommandMapping, ConstantMapping, GlobalMapping, InputMapping, PresenceMapping, TypeMapping } from './mapping'
import { headOf, tailOf } from './path-segments'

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
  fills.filter(fill => fill.path.length > 0 && headOf(fill.path) === name).map(fill => ({ ...fill, path: fill.path.slice(1) }))

const shapeOf = (fills: readonly Fill[]): Shape => {
  const names = [...new Set(fills.flatMap(fill => fill.path.slice(0, 1)))]
  const members: Shape = { kind: 'object', members: names.map(name => ({ name, shape: shapeOf(under(fills, name)) })) }
  return fills.filter(fill => fill.path.length === 0).reduce<Shape>((_, { value, type }) => ({ kind: 'value', value, type }), members)
}

export const shapeExpression = (shape: Shape): Expression =>
  shape.kind === 'value'
    ? shape.value
    : {
        kind: 'record',
        layout: 'multi-line',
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
  const last = tailOf(field)
  return all.filter(other => tailOf(other.field) === last).length > 1 ? joinedName(field) : last
}

const typeText = (type: TypeMapping): string => (typeof type === 'string' ? type : type.values.map(compactJson).join(' | '))

const valueTypeOf = ({ type, presence }: { readonly type: TypeMapping; readonly presence: PresenceMapping }): string =>
  presence.kind === 'optional'
    ? `{ readonly kind: 'given'; readonly value: ${typeText(type)} } | { readonly kind: 'absent' }`
    : typeText(type)

export const inputTypeOf = (input: InputMapping | GlobalMapping): string => (input.kind === 'switch' ? 'boolean' : valueTypeOf(input))

export const constantTypeOf = (constant: ConstantMapping): string => compactJson(constant.value)

const readFrom = (source: string, name: string): Expression => ({
  kind: 'member',
  object: { kind: 'identifier', name: source },
  property: name,
})

const holdsRecord = (value: DataValue): boolean => {
  if (isScalar(value)) return false
  return isList(value) ? value.some(holdsRecord) : Object.keys(value).length > 0
}

const dataExpression = (value: DataValue): Expression => {
  if (isScalar(value)) return { kind: 'data', value }
  if (isList(value)) return { kind: 'array', layout: holdsRecord(value) ? 'multi-line' : 'inline', elements: value.map(dataExpression) }
  return {
    kind: 'record',
    layout: 'multi-line',
    entries: Object.entries(value).map(([key, item]) => ({ key, value: dataExpression(item) })),
  }
}

const constantFill = (constant: ConstantMapping): Fill => ({
  path: constant.field,
  value: dataExpression(constant.value),
  type: constantTypeOf(constant),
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
  if (command.arguments.length > 0) return command.arguments.map(name => shapeOf(under(fills, name)))
  return fills.length === 0 ? [] : [shapeOf(fills)]
}

export const configShape = (globals: readonly GlobalMapping[]): Shape =>
  shapeOf(
    globals.map(global => ({ path: global.field, value: readFrom('config', nameIn(globals, global.field)), type: inputTypeOf(global) })),
  )
