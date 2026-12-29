import type {
  ArrowBody,
  ClassDeclaration,
  ClassMember,
  ConstDeclaration,
  DataValue,
  Declaration,
  Expression,
  ImportAttribute,
  ImportDeclaration,
  ImportGroup,
  ImportSpecifier,
  Layout,
  ModuleDescription,
  Parameter,
  Statement,
  TypeAnnotation,
  TypeReference,
} from './description'

const TOP = ''

const deeper = (indent: string): string => `${indent}  `

const hex = (code: number, width: number): string => code.toString(16).padStart(width, '0')

const escapeUnit = (unit: string): string => {
  if (unit === '\\' || unit === "'") return `\\${unit}`
  if (unit === '\n') return '\\n'
  if (unit === '\r') return '\\r'
  if (unit === '\t') return '\\t'
  const code = unit.charCodeAt(0)
  if (code < 0x20 || code === 0x7f) return `\\x${hex(code, 2)}`
  if (code > 0x7e) return `\\u${hex(code, 4)}`
  return unit
}

const stringLiteral = (text: string): string => {
  const units: string[] = []
  for (let index = 0; index < text.length; index += 1) {
    units.push(escapeUnit(text.charAt(index)))
  }
  return `'${units.join('')}'`
}

const identifierPattern = /^[A-Za-z_$][A-Za-z0-9_$]*$/

const propertyKey = (key: string): string => (identifierPattern.test(key) ? key : stringLiteral(key))

const numberLiteral = (value: number): string => (Object.is(value, -0) ? '-0' : String(value))

const isDataList = (value: DataValue): value is readonly DataValue[] => Array.isArray(value)

const block = (open: string, entries: readonly string[], close: string, indent: string): string =>
  entries.length === 0 ? `${open}${close}` : `${open}\n${entries.map(entry => `${deeper(indent)}${entry},\n`).join('')}${indent}${close}`

const recordBraces = { open: '{', close: '}', padding: ' ' }

const arrayBrackets = { open: '[', close: ']', padding: '' }

const laidOut = (
  layout: Layout,
  delimiters: { readonly open: string; readonly close: string; readonly padding: string },
  entries: readonly string[],
  indent: string,
): string => {
  if (layout === 'multi-line') return block(delimiters.open, entries, delimiters.close, indent)
  return entries.length === 0
    ? `${delimiters.open}${delimiters.close}`
    : `${delimiters.open}${delimiters.padding}${entries.join(', ')}${delimiters.padding}${delimiters.close}`
}

const entryIndent = (layout: Layout, indent: string): string => (layout === 'multi-line' ? deeper(indent) : indent)

const dataLiteral = (value: DataValue, indent: string): string => {
  if (value === null) return 'null'
  if (typeof value === 'string') return stringLiteral(value)
  if (typeof value === 'number') return numberLiteral(value)
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  if (isDataList(value)) {
    return block(
      '[',
      value.map(item => dataLiteral(item, deeper(indent))),
      ']',
      indent,
    )
  }
  return block(
    '{',
    Object.entries(value).map(([key, item]) => `${propertyKey(key)}: ${dataLiteral(item, deeper(indent))}`),
    '}',
    indent,
  )
}

const typeReference = (reference: TypeReference): string =>
  reference.arguments.length === 0 ? reference.name : `${reference.name}<${reference.arguments.map(typeReference).join(', ')}>`

const annotation = (type: TypeAnnotation): string => (type.kind === 'inferred' ? '' : `: ${typeReference(type.reference)}`)

const parameterList = (parameters: readonly Parameter[]): string =>
  `(${parameters.map(parameter => `${parameter.name}${annotation(parameter.type)}`).join(', ')})`

const startsWithBrace = (expression: Expression): boolean =>
  expression.kind === 'record' ||
  (expression.kind === 'data' && typeof expression.value === 'object' && expression.value !== null && !isDataList(expression.value))

const operand = (expression: Expression, indent: string): string => {
  const text = expressionText(expression, indent)
  return expression.kind === 'identifier' || expression.kind === 'member' || expression.kind === 'call' || expression.kind === 'this'
    ? text
    : `(${text})`
}

const grouped = (expression: Expression, indent: string, groupedKinds: readonly Expression['kind'][]): string => {
  const text = expressionText(expression, indent)
  return groupedKinds.includes(expression.kind) ? `(${text})` : text
}

const binaryOperandKinds: readonly Expression['kind'][] = ['binary', 'conditional', 'arrow', 'assign']

const conditionKinds: readonly Expression['kind'][] = ['conditional', 'arrow', 'assign']

const asyncPrefix = (async: boolean): string => (async ? 'async ' : '')

const spansLines = (text: string): boolean => text.includes('\n')

const isList = (expression: Expression): boolean =>
  expression.kind === 'array' || (expression.kind === 'data' && isDataList(expression.value))

const arrowParameters = (parameters: readonly Parameter[], returnType: TypeAnnotation): string => {
  const bare = parameters.length === 1 && returnType.kind === 'inferred' && parameters.every(({ type }) => type.kind === 'inferred')
  return bare ? parameters.map(({ name }) => name).join('') : `${parameterList(parameters)}${annotation(returnType)}`
}

const arrowBody = (body: ArrowBody, indent: string): string => {
  if (body.kind === 'block') return ` ${statementBlock(body.statements, indent)}`
  const text = expressionText(body.expression, indent)
  if (startsWithBrace(body.expression)) return ` (${text})`
  if (isList(body.expression) || !spansLines(text)) return ` ${text}`
  return `\n${deeper(indent)}${expressionText(body.expression, deeper(indent))}`
}

const argumentList = (args: readonly Expression[], indent: string): string => {
  const texts = args.map(argument => expressionText(argument, indent))
  const [last, beforeLast] = [args.slice(-1), args.slice(-2, -1)]
  const lastIsAlone = !beforeLast.some(({ kind }) => last.some(argument => argument.kind === kind))
  const inOneRow = !texts.slice(0, -1).some(spansLines) && (lastIsAlone || !texts.some(spansLines))
  if (inOneRow) return `(${texts.join(', ')})`
  return block(
    '(',
    args.map(argument => expressionText(argument, deeper(indent))),
    ')',
    indent,
  )
}

const expressionText = (expression: Expression, indent: string): string => {
  switch (expression.kind) {
    case 'data':
      return dataLiteral(expression.value, indent)
    case 'identifier':
      return expression.name
    case 'member':
      return `${operand(expression.object, indent)}.${expression.property}`
    case 'call':
      return `${operand(expression.callee, indent)}${argumentList(expression.arguments, indent)}`
    case 'await':
      return `await ${operand(expression.expression, indent)}`
    case 'void':
      return `void ${operand(expression.expression, indent)}`
    case 'arrow':
      return `${asyncPrefix(expression.async)}${arrowParameters(expression.parameters, expression.returnType)} =>${arrowBody(expression.body, indent)}`
    case 'record':
      return laidOut(
        expression.layout,
        recordBraces,
        expression.entries.map(
          entry => `${propertyKey(entry.key)}: ${expressionText(entry.value, entryIndent(expression.layout, indent))}`,
        ),
        indent,
      )
    case 'array':
      return laidOut(
        expression.layout,
        arrayBrackets,
        expression.elements.map(element => expressionText(element, entryIndent(expression.layout, indent))),
        indent,
      )
    case 'regexp':
      return `/${expression.pattern}/${expression.flags}`
    case 'this':
      return 'this'
    case 'assign':
      return `${expressionText(expression.target, indent)} = ${expressionText(expression.value, indent)}`
    case 'typeof':
      return `typeof ${operand(expression.operand, indent)}`
    case 'binary':
      return `${grouped(expression.left, indent, binaryOperandKinds)} ${expression.operator} ${grouped(expression.right, indent, binaryOperandKinds)}`
    case 'conditional':
      return `${grouped(expression.condition, indent, conditionKinds)} ? ${expressionText(expression.whenTrue, indent)} : ${expressionText(expression.whenFalse, indent)}`
  }
}

const exportPrefix = (exported: boolean): string => (exported ? 'export ' : '')

const constText = (declaration: ConstDeclaration, indent: string): string =>
  `const ${declaration.name}${annotation(declaration.type)} = ${expressionText(declaration.value, indent)}`

const guardStatementStart = (text: string): string => (text.startsWith('(') || text.startsWith('[') ? `;${text}` : text)

const statementText = (statement: Statement, indent: string): string => {
  switch (statement.kind) {
    case 'return':
      return statement.value.kind === 'none' ? 'return' : `return ${expressionText(statement.value.expression, indent)}`
    case 'expression':
      return guardStatementStart(
        startsWithBrace(statement.expression)
          ? `(${expressionText(statement.expression, indent)})`
          : expressionText(statement.expression, indent),
      )
    case 'const':
      return constText(statement, indent)
    case 'if':
      return `if (${expressionText(statement.condition, indent)}) ${statementBlock(statement.then, indent)}${
        statement.otherwise.kind === 'else' ? ` else ${statementBlock(statement.otherwise.statements, indent)}` : ''
      }`
  }
}

const statementBlock = (statements: readonly Statement[], indent: string): string =>
  statements.length === 0
    ? '{}'
    : `{\n${statements.map(statement => `${deeper(indent)}${statementText(statement, deeper(indent))}\n`).join('')}${indent}}`

const memberText = (member: ClassMember): string =>
  `${deeper(TOP)}${member.readonly ? 'readonly ' : ''}${propertyKey(member.name)} = ${expressionText(member.value, deeper(TOP))}\n`

const classText = (declaration: ClassDeclaration): string => {
  const heritage = declaration.heritage.kind === 'none' ? '' : ` extends ${operand(declaration.heritage.expression, TOP)}`
  const body = declaration.members.length === 0 ? '{}' : `{\n${declaration.members.map(memberText).join('')}}`
  return `${exportPrefix(declaration.exported)}class ${declaration.name}${heritage} ${body}`
}

const declarationText = (declaration: Declaration): string => {
  switch (declaration.kind) {
    case 'const':
      return `${exportPrefix(declaration.exported)}${constText(declaration, TOP)}`
    case 'function':
      return `${exportPrefix(declaration.exported)}${asyncPrefix(declaration.async)}function ${declaration.name}${parameterList(declaration.parameters)}${annotation(declaration.returnType)} ${statementBlock(declaration.body, TOP)}`
    case 'class':
      return classText(declaration)
    case 'expression':
      return statementText(declaration, TOP)
  }
}

const specifierText = (specifier: ImportSpecifier, wholeTypeOnly: boolean): string =>
  `${specifier.typeOnly && !wholeTypeOnly ? 'type ' : ''}${specifier.name}${specifier.alias.kind === 'none' ? '' : ` as ${specifier.alias.name}`}`

const attributesText = (attributes: readonly ImportAttribute[]): string =>
  attributes.length === 0
    ? ''
    : ` with { ${attributes.map(attribute => `${propertyKey(attribute.key)}: ${stringLiteral(attribute.value)}`).join(', ')} }`

const importClause = (declaration: ImportDeclaration): string => {
  const bindings: string[] = []
  if (declaration.default.kind === 'default') bindings.push(declaration.default.name)
  if (declaration.names.length > 0) {
    bindings.push(`{ ${declaration.names.map(specifier => specifierText(specifier, declaration.typeOnly)).join(', ')} }`)
  }
  return bindings.join(', ')
}

const importText = (declaration: ImportDeclaration): string => {
  const specifier = `${stringLiteral(declaration.from)}${attributesText(declaration.attributes)}`
  const clause = importClause(declaration)
  if (clause === '') return `import ${specifier}`
  return `import ${declaration.typeOnly ? 'type ' : ''}${clause} from ${specifier}`
}

const groupText = (group: ImportGroup): string => group.map(importText).join('\n')

const headerText = (header: string): string =>
  header
    .split('\n')
    .map(line => (line === '' ? '//' : `// ${line}`))
    .join('\n')

export const renderModule = (description: ModuleDescription): string => {
  const headers = description.header.kind === 'none' ? [] : [headerText(description.header.text)]
  const groups = description.imports.filter(group => group.length > 0)
  const imports = groups.length === 0 ? [] : [groups.map(groupText).join('\n\n')]
  return `${[...headers, ...imports, ...description.declarations.map(declarationText)].join('\n\n')}\n`
}
