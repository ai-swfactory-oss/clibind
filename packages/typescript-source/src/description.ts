export type DataValue = string | number | boolean | null | readonly DataValue[] | { readonly [key: string]: DataValue }

export interface None {
  readonly kind: 'none'
}

export interface TypeReference {
  readonly name: string
  readonly arguments: readonly TypeReference[]
}

export type TypeAnnotation = { readonly kind: 'typed'; readonly reference: TypeReference } | { readonly kind: 'inferred' }

export interface Parameter {
  readonly name: string
  readonly type: TypeAnnotation
}

export type Layout = 'inline' | 'multi-line'

export interface RecordEntry {
  readonly key: string
  readonly value: Expression
}

export interface RecordExpression {
  readonly kind: 'record'
  readonly layout: Layout
  readonly entries: readonly RecordEntry[]
}

export interface ArrayExpression {
  readonly kind: 'array'
  readonly layout: Layout
  readonly elements: readonly Expression[]
}

export interface RegExpExpression {
  readonly kind: 'regexp'
  readonly pattern: string
  readonly flags: string
}

export interface ThisExpression {
  readonly kind: 'this'
}

export type ArrowBody =
  | { readonly kind: 'expression'; readonly expression: Expression }
  | { readonly kind: 'block'; readonly statements: readonly Statement[] }

export interface ArrowExpression {
  readonly kind: 'arrow'
  readonly async: boolean
  readonly parameters: readonly Parameter[]
  readonly returnType: TypeAnnotation
  readonly body: ArrowBody
}

export type Expression =
  | { readonly kind: 'data'; readonly value: DataValue }
  | { readonly kind: 'identifier'; readonly name: string }
  | { readonly kind: 'member'; readonly object: Expression; readonly property: string }
  | { readonly kind: 'call'; readonly callee: Expression; readonly arguments: readonly Expression[] }
  | { readonly kind: 'await'; readonly expression: Expression }
  | { readonly kind: 'void'; readonly expression: Expression }
  | ArrowExpression
  | RecordExpression
  | ArrayExpression
  | RegExpExpression
  | ThisExpression
  | AssignExpression
  | TypeOfExpression
  | BinaryExpression
  | ConditionalExpression

export interface TypeOfExpression {
  readonly kind: 'typeof'
  readonly operand: Expression
}

export interface BinaryExpression {
  readonly kind: 'binary'
  readonly operator: '===' | '!==' | '&&' | '||'
  readonly left: Expression
  readonly right: Expression
}

export interface ConditionalExpression {
  readonly kind: 'conditional'
  readonly condition: Expression
  readonly whenTrue: Expression
  readonly whenFalse: Expression
}

export interface AssignExpression {
  readonly kind: 'assign'
  readonly target: Expression
  readonly value: Expression
}

export interface ConstDeclaration {
  readonly kind: 'const'
  readonly name: string
  readonly exported: boolean
  readonly type: TypeAnnotation
  readonly value: Expression
}

export interface FunctionDeclaration {
  readonly kind: 'function'
  readonly name: string
  readonly exported: boolean
  readonly async: boolean
  readonly parameters: readonly Parameter[]
  readonly returnType: TypeAnnotation
  readonly body: readonly Statement[]
}

export interface ClassMember {
  readonly name: string
  readonly readonly: boolean
  readonly value: Expression
}

export type ClassHeritage = { readonly kind: 'extends'; readonly expression: Expression } | None

export interface ClassDeclaration {
  readonly kind: 'class'
  readonly name: string
  readonly exported: boolean
  readonly heritage: ClassHeritage
  readonly members: readonly ClassMember[]
}

export interface ExpressionStatement {
  readonly kind: 'expression'
  readonly expression: Expression
}

export interface IfStatement {
  readonly kind: 'if'
  readonly condition: Expression
  readonly then: readonly Statement[]
  readonly otherwise: { readonly kind: 'else'; readonly statements: readonly Statement[] } | None
}

export interface ReturnStatement {
  readonly kind: 'return'
  readonly value: { readonly kind: 'value'; readonly expression: Expression } | None
}

export type Statement = ReturnStatement | ExpressionStatement | ConstDeclaration | IfStatement

export type Declaration = ConstDeclaration | FunctionDeclaration | ClassDeclaration | ExpressionStatement

export interface ImportSpecifier {
  readonly name: string
  readonly alias: { readonly kind: 'alias'; readonly name: string } | None
  readonly typeOnly: boolean
}

export type ImportDefault = { readonly kind: 'default'; readonly name: string } | None

export interface ImportAttribute {
  readonly key: string
  readonly value: string
}

export interface ImportDeclaration {
  readonly from: string
  readonly typeOnly: boolean
  readonly default: ImportDefault
  readonly names: readonly ImportSpecifier[]
  readonly attributes: readonly ImportAttribute[]
}

export type ImportGroup = readonly ImportDeclaration[]

export interface ModuleDescription {
  readonly header: { readonly kind: 'header'; readonly text: string } | None
  readonly imports: readonly ImportGroup[]
  readonly declarations: readonly Declaration[]
}
