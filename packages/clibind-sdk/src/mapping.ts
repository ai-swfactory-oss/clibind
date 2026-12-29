import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import type { DataValue } from '@ai-swfactory-oss/typescript-source'
import { z } from 'zod'

export type ScalarType = 'string' | 'number'

export interface ChoiceMapping {
  readonly kind: 'choice'
  readonly values: readonly string[]
}

export type TypeMapping = ScalarType | ChoiceMapping

export type PresenceMapping =
  | { readonly kind: 'required' }
  | { readonly kind: 'defaulted'; readonly value: string | number }
  | { readonly kind: 'optional' }

export type OutputForm = 'json' | 'lines' | 'exit-code' | 'line-stream' | 'json-stream'

export type ReportMapping = { readonly kind: 'none' } | { readonly kind: 'option'; readonly name: string }

export interface SdkMapping {
  readonly package: string
  readonly create: string
  readonly report: ReportMapping
}

export interface PositionalMapping {
  readonly kind: 'positional'
  readonly field: readonly string[]
  readonly type: TypeMapping
  readonly presence: PresenceMapping
  readonly description: string
  readonly hidden: boolean
}

export interface OptionMapping {
  readonly kind: 'option'
  readonly flag: string
  readonly field: readonly string[]
  readonly type: TypeMapping
  readonly presence: PresenceMapping
  readonly description: string
  readonly hidden: boolean
}

export type NegationMapping = { readonly kind: 'none' } | { readonly kind: 'flag'; readonly flag: string }

export interface SwitchMapping {
  readonly kind: 'switch'
  readonly flag: string
  readonly field: readonly string[]
  readonly default: boolean
  readonly negation: NegationMapping
  readonly description: string
  readonly hidden: boolean
}

export type InputMapping = PositionalMapping | OptionMapping | SwitchMapping

export interface GlobalOptionMapping {
  readonly kind: 'option'
  readonly flag: string
  readonly env: string
  readonly field: readonly string[]
  readonly type: TypeMapping
  readonly presence: PresenceMapping
  readonly description: string
}

export interface EnvironmentMapping {
  readonly kind: 'environment'
  readonly env: string
  readonly field: readonly string[]
  readonly type: TypeMapping
  readonly presence: PresenceMapping
  readonly description: string
}

export interface GlobalSwitchMapping {
  readonly kind: 'switch'
  readonly flag: string
  readonly env: string
  readonly field: readonly string[]
  readonly default: boolean
  readonly negation: NegationMapping
  readonly description: string
}

export type GlobalMapping = GlobalOptionMapping | GlobalSwitchMapping | EnvironmentMapping

export interface ConstantMapping {
  readonly field: readonly string[]
  readonly value: DataValue
}

export interface CommandMapping {
  readonly words: readonly string[]
  readonly operation: readonly string[]
  readonly arguments: readonly string[]
  readonly description: string
  readonly hidden: boolean
  readonly input: readonly InputMapping[]
  readonly constants: readonly ConstantMapping[]
  readonly output: OutputForm
  readonly exits: Readonly<Record<string, number>>
}

export interface CliMapping {
  readonly name: string
  readonly description: string
  readonly sdk: SdkMapping
  readonly globals: readonly GlobalMapping[]
  readonly groups: Readonly<Record<string, string>>
  readonly commands: readonly CommandMapping[]
}

export interface MappingIssue {
  readonly path: readonly string[]
  readonly message: string
}

export interface InvalidMapping {
  readonly kind: 'invalid-mapping'
  readonly issues: readonly MappingIssue[]
}

export type MappingJsonSchema = Readonly<Record<string, unknown>>

const FLAG = /^--?[A-Za-z0-9][-A-Za-z0-9]*$/

const ENV = /^[A-Za-z_][A-Za-z0-9_]*$/

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/

const WORD = /^[A-Za-z0-9][-A-Za-z0-9_]*$/

const PACKAGE = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/

const text = z.string().min(1)

const flag = z.string().regex(FLAG)

const field = z.array(z.string().regex(IDENTIFIER)).min(1)

const words = z
  .array(text)
  .min(1)
  .refine(values => new Set(values).size === values.length, 'A word is listed more than once')

const type = z.union(
  [z.enum(['string', 'number']), z.strictObject({ kind: z.literal('choice'), values: words })],
  'Invalid type: expected "string", "number" or a choice with its values',
)

const presence = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('required') }),
  z.strictObject({ kind: z.literal('defaulted'), value: z.union([z.string(), z.number()]) }),
  z.strictObject({ kind: z.literal('optional') }),
])

const negation = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  z.strictObject({ kind: z.literal('flag'), flag }),
])

const hidden = z.boolean()

const inputSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('positional'), field, type, presence, description: text, hidden }),
  z.strictObject({ kind: z.literal('option'), flag, field, type, presence, description: text, hidden }),
  z.strictObject({ kind: z.literal('switch'), flag, field, default: z.boolean(), negation, description: text, hidden }),
])

const env = z.string().regex(ENV)

const globalSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('option'), flag, env, field, type, presence, description: text }),
  z.strictObject({ kind: z.literal('switch'), flag, env, field, default: z.boolean(), negation, description: text }),
  z.strictObject({ kind: z.literal('environment'), env, field, type, presence, description: text }),
])

const commandSchema = z.strictObject({
  words: z.array(z.string().regex(WORD)).min(1),
  operation: field,
  arguments: z.array(z.string().regex(IDENTIFIER)),
  description: text,
  hidden,
  input: z.array(inputSchema),
  constants: z.array(z.strictObject({ field, value: z.json() })),
  output: z.enum(['json', 'lines', 'exit-code', 'line-stream', 'json-stream']),
  exits: z.record(text, z.number()),
})

const report = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  z.strictObject({ kind: z.literal('option'), name: z.string().regex(IDENTIFIER) }),
])

export const mappingSchema = z.strictObject({
  name: z.string().regex(WORD),
  description: text,
  sdk: z.strictObject({ package: z.string().regex(PACKAGE), create: z.string().regex(IDENTIFIER), report }),
  globals: z.array(globalSchema),
  groups: z.record(text, text),
  commands: z.array(commandSchema).min(1),
})

const JSON_SCHEMA: MappingJsonSchema = z.toJSONSchema(mappingSchema)

export const parseMapping = (data: unknown): Result<CliMapping, InvalidMapping> => {
  const result = mappingSchema.safeParse(data)
  if (result.success) return ok(result.data)
  return err({
    kind: 'invalid-mapping',
    issues: result.error.issues.map(issue => ({ path: issue.path.map(String), message: issue.message })),
  })
}

export const mappingJsonSchema = (): MappingJsonSchema => JSON_SCHEMA
