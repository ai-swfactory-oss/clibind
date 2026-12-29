import {
  type Expression,
  type ImportDeclaration,
  type Parameter,
  type RecordEntry,
  renderTypeScriptSource,
} from '@ai-swfactory-oss/typescript-source'

import { compactJson } from './json'
import type {
  CliMapping,
  CommandMapping,
  GlobalMapping,
  GlobalSwitchMapping,
  InputMapping,
  PresenceMapping,
  ReportMapping,
  SwitchMapping,
  TypeMapping,
} from './mapping'
import { argumentShapes, configShape, nameIn, shapeExpression } from './shape'
import { isStreamForm } from './stream-form'

export type KnownPort = 'clock' | 'files'

export const KNOWN_PORTS: readonly KnownPort[] = ['clock', 'files']

export const CLI_PATH = 'cli.ts'

export const OPENCLI_PATH = 'cli.opencli.json'

const INTERPRETER = '#!/usr/bin/env node'

const RUNTIME = '@ai-swfactory-oss/clibind-runtime'

const FILES_ROOT = '/'

const LINE_WIDTH = 140

const GLOBAL_VALUES_INDENT = 10

const INPUT_VALUES_INDENT = 14

interface NamedImport {
  readonly from: string
  readonly name: string
}

interface PortAdapter {
  readonly create: NamedImport
  readonly arguments: readonly Expression[]
}

const CREATE_RUNTIME: NamedImport = { from: RUNTIME, name: 'createClibindRuntime' }

const FAILURE_CODE: NamedImport = { from: RUNTIME, name: 'failureCodeOf' }

const NODE_FILES: NamedImport = { from: '@ai-swfactory-oss/files/node', name: 'createNodeFiles' }

const NODE_PROCESS: NamedImport = { from: '@ai-swfactory-oss/process/node', name: 'createNodeOwnProcess' }

const NODE_TERMINAL: NamedImport = { from: '@ai-swfactory-oss/terminal/node', name: 'createNodeTerminal' }

const STANDARD_CLOCK: NamedImport = { from: '@ai-swfactory-oss/clock/standard', name: 'createStandardClock' }

const identifier = (name: string): Expression => ({ kind: 'identifier', name })

const member = (object: Expression, property: string): Expression => ({ kind: 'member', object, property })

const call = (callee: Expression, args: readonly Expression[]): Expression => ({ kind: 'call', callee, arguments: args })

const data = (value: string | number | boolean): Expression => ({ kind: 'data', value })

const text = (value: string): Expression => data(value)

const inline = (entries: readonly RecordEntry[]): Expression => ({ kind: 'record', layout: 'inline', entries })

const block = (entries: readonly RecordEntry[]): Expression => ({ kind: 'record', layout: 'multi-line', entries })

const list = (elements: readonly Expression[]): Expression => ({ kind: 'array', layout: 'inline', elements })

const parameter = (name: string): Parameter => ({ name, type: { kind: 'inferred' } })

const arrow = (names: readonly string[], expression: Expression): Expression => ({
  kind: 'arrow',
  async: false,
  parameters: names.map(parameter),
  returnType: { kind: 'inferred' },
  body: { kind: 'expression', expression },
})

const created = (from: NamedImport, args: readonly Expression[]): Expression => call(identifier(from.name), args)

const PORT_ADAPTERS: Readonly<Record<KnownPort, PortAdapter>> = {
  clock: { create: STANDARD_CLOCK, arguments: [] },
  files: { create: NODE_FILES, arguments: [inline([{ key: 'root', value: call(member(identifier('process'), 'cwd'), []) }])] },
}

const portsEntry = (ports: readonly KnownPort[]): RecordEntry => ({
  key: 'ports',
  value: inline(ports.map(port => ({ key: port, value: created(PORT_ADAPTERS[port].create, PORT_ADAPTERS[port].arguments) }))),
})

const sdkOptions = (report: ReportMapping, ports: readonly KnownPort[]): readonly RecordEntry[] => [
  ...(ports.length === 0 ? [] : [portsEntry(ports)]),
  ...(report.kind === 'option' ? [{ key: report.name, value: identifier('report') }] : []),
]

const sdkParameters = ({ sdk, globals }: CliMapping): readonly string[] => {
  if (sdk.report.kind === 'option') return ['config', 'report']
  return globals.length === 0 ? [] : ['config']
}

const createSdk = (mapping: CliMapping, ports: readonly KnownPort[]): Expression => {
  const options = sdkOptions(mapping.sdk.report, ports)
  const config = mapping.globals.length === 0 && options.length === 0 ? [] : [shapeExpression(configShape(mapping.globals))]
  return arrow(sdkParameters(mapping), call(identifier(mapping.sdk.create), options.length === 0 ? config : [...config, inline(options)]))
}

const versionFrom = (packageName: string): Expression =>
  block([
    { key: 'packageName', value: text(packageName) },
    {
      key: 'fromPath',
      value: call(member(call(identifier('fileURLToPath'), [member(member(identifier('import'), 'meta'), 'url')]), 'slice'), [
        { kind: 'data', value: FILES_ROOT.length },
      ]),
    },
  ])

const presenceRecord = (presence: PresenceMapping): Expression =>
  inline([
    { key: 'kind', value: text(presence.kind) },
    ...(presence.kind === 'defaulted' ? [{ key: 'value', value: data(presence.value) }] : []),
  ])

const valuesLayout = (values: readonly string[], indent: number): 'inline' | 'multi-line' =>
  indent + `values: [${values.map(compactJson).join(', ')}],`.length > LINE_WIDTH ? 'multi-line' : 'inline'

const typeExpression = (type: TypeMapping, valuesIndent: number): Expression =>
  typeof type === 'string'
    ? text(type)
    : block([
        { key: 'kind', value: text(type.kind) },
        { key: 'values', value: { kind: 'array', layout: valuesLayout(type.values, valuesIndent), elements: type.values.map(text) } },
      ])

const switchStates = ({ default: initial, negation }: SwitchMapping | GlobalSwitchMapping): readonly RecordEntry[] => [
  { key: 'default', value: data(initial) },
  {
    key: 'negation',
    value: inline([
      { key: 'kind', value: text(negation.kind) },
      ...(negation.kind === 'flag' ? [{ key: 'flag', value: text(negation.flag) }] : []),
    ]),
  },
]

const globalEntries = (global: GlobalMapping): readonly RecordEntry[] =>
  global.kind === 'switch'
    ? switchStates(global)
    : [
        { key: 'type', value: typeExpression(global.type, GLOBAL_VALUES_INDENT) },
        { key: 'presence', value: presenceRecord(global.presence) },
      ]

const globalsRecord = ({ globals }: CliMapping): Expression =>
  block(
    globals.map(global => ({
      key: nameIn(globals, global.field),
      value: block([
        { key: 'kind', value: text(global.kind) },
        ...(global.kind === 'environment' ? [] : [{ key: 'flag', value: text(global.flag) }]),
        { key: 'env', value: text(global.env) },
        ...globalEntries(global),
      ]),
    })),
  )

const inputEntry = (input: InputMapping): Expression => {
  switch (input.kind) {
    case 'positional':
      return block([
        { key: 'kind', value: text(input.kind) },
        { key: 'type', value: typeExpression(input.type, INPUT_VALUES_INDENT) },
        { key: 'presence', value: presenceRecord(input.presence) },
      ])
    case 'option':
      return block([
        { key: 'kind', value: text(input.kind) },
        { key: 'flag', value: text(input.flag) },
        { key: 'type', value: typeExpression(input.type, INPUT_VALUES_INDENT) },
        { key: 'presence', value: presenceRecord(input.presence) },
      ])
    case 'switch':
      return block([{ key: 'kind', value: text(input.kind) }, { key: 'flag', value: text(input.flag) }, ...switchStates(input)])
  }
}

const exitEntries = (command: CommandMapping): Expression => {
  const exits = Object.entries(command.exits)
  return {
    kind: 'array',
    layout: exits.length > 1 ? 'multi-line' : 'inline',
    elements: exits.map(([kind, code]) =>
      inline([
        { key: 'kind', value: text(kind) },
        { key: 'code', value: created(FAILURE_CODE, [{ kind: 'data', value: code }]) },
      ]),
    ),
  }
}

const definition = (command: CommandMapping): Expression =>
  block([
    { key: 'words', value: list(command.words.map(text)) },
    { key: 'input', value: block(command.input.map(input => ({ key: nameIn(command.input, input.field), value: inputEntry(input) }))) },
    { key: 'output', value: text(command.output) },
    { key: 'exits', value: exitEntries(command) },
  ])

const operationCall = (command: CommandMapping): Expression =>
  arrow(
    command.input.length === 0 ? ['sdk'] : ['sdk', 'input'],
    call(command.operation.reduce(member, identifier('sdk')), argumentShapes(command).map(shapeExpression)),
  )

const commandArgument = (command: CommandMapping): Expression => {
  const names = isStreamForm(command.output) ? ['command', 'stream'] : ['command']
  return arrow(names, call(identifier(names.slice(-1).join('')), [definition(command), operationCall(command)]))
}

const runtime = (): Expression =>
  created(CREATE_RUNTIME, [
    block([
      {
        key: 'ports',
        value: block([
          { key: 'terminal', value: created(NODE_TERMINAL, []) },
          { key: 'process', value: created(NODE_PROCESS, []) },
          { key: 'files', value: created(NODE_FILES, [inline([{ key: 'root', value: text(FILES_ROOT) }])]) },
        ]),
      },
    ]),
  ])

const mainInput = (mapping: CliMapping, packageName: string): Expression =>
  block([
    { key: 'argv', value: call(member(member(identifier('process'), 'argv'), 'slice'), [{ kind: 'data', value: 2 }]) },
    { key: 'env', value: member(identifier('process'), 'env') },
    { key: 'versionFrom', value: versionFrom(packageName) },
    { key: 'opencli', value: identifier('opencli') },
    { key: 'globals', value: globalsRecord(mapping) },
  ])

const compared = (left: string, right: string): number => {
  if (left === right) return 0
  return left < right ? -1 : 1
}

const importOf = (from: string, names: readonly string[]): ImportDeclaration => ({
  from,
  typeOnly: false,
  default: { kind: 'none' },
  names: names.map(name => ({ name, alias: { kind: 'none' }, typeOnly: false })),
  attributes: [],
})

const defaultImport = (from: string, name: string): ImportDeclaration => ({ ...importOf(from, []), default: { kind: 'default', name } })

const importsOf = (named: readonly NamedImport[]): readonly ImportDeclaration[] =>
  [...new Set(named.map(entry => entry.from))]
    .sort(compared)
    .map(from => importOf(from, [...new Set(named.filter(entry => entry.from === from).map(entry => entry.name))].sort(compared)))

const packageImports = (mapping: CliMapping, ports: readonly KnownPort[]): readonly ImportDeclaration[] =>
  importsOf([
    CREATE_RUNTIME,
    ...(mapping.commands.some(command => Object.keys(command.exits).length > 0) ? [FAILURE_CODE] : []),
    NODE_FILES,
    NODE_PROCESS,
    NODE_TERMINAL,
    ...ports.map(port => PORT_ADAPTERS[port].create),
    { from: mapping.sdk.package, name: mapping.sdk.create },
  ])

export const cliSource = (mapping: CliMapping, packageName: string, ports: readonly KnownPort[]): string => {
  const source = renderTypeScriptSource({
    header: { kind: 'none' },
    imports: [
      [defaultImport('node:process', 'process'), importOf('node:url', ['fileURLToPath'])],
      packageImports(mapping, ports),
      [{ ...defaultImport(`./${OPENCLI_PATH}`, 'opencli'), attributes: [{ key: 'type', value: 'json' }] }],
    ],
    declarations: [
      {
        kind: 'expression',
        expression: {
          kind: 'void',
          expression: call(member(runtime(), 'main'), [
            mainInput(mapping, packageName),
            createSdk(mapping, ports),
            ...mapping.commands.map(commandArgument),
          ]),
        },
      },
    ],
  })
  return `${INTERPRETER}\n${source}`
}
