import { type Expression, type ImportDeclaration, type RecordEntry, renderTypeScriptSource } from '@ai-swfactory-oss/typescript-source'

import type { CliMapping, CommandMapping, InputMapping } from './mapping'
import { argumentShapes, configShape, nameIn, shapeExpression } from './shape'

export const CLI_PATH = 'cli.ts'

export const OPENCLI_PATH = 'cli.opencli.json'

const INTERPRETER = '#!/usr/bin/env node'

const RUNTIME = '@ai-swfactory-oss/clibind-runtime'

const FILES_ROOT = '/'

interface NamedImport {
  readonly from: string
  readonly name: string
}

const CREATE_RUNTIME: NamedImport = { from: RUNTIME, name: 'createClibindRuntime' }

const FAILURE_CODE: NamedImport = { from: RUNTIME, name: 'failureCodeOf' }

const VERSION_READER: NamedImport = { from: `${RUNTIME}/own-version`, name: 'createOwnVersionReader' }

const NODE_FILES: NamedImport = { from: '@ai-swfactory-oss/files/node', name: 'createNodeFiles' }

const NODE_PROCESS: NamedImport = { from: '@ai-swfactory-oss/process/node', name: 'createNodeOwnProcess' }

const NODE_TERMINAL: NamedImport = { from: '@ai-swfactory-oss/terminal/node', name: 'createNodeTerminal' }

const PORT_ADAPTERS: ReadonlyMap<string, NamedImport> = new Map([
  ['clock', { from: '@ai-swfactory-oss/clock/standard', name: 'createStandardClock' }],
])

export const KNOWN_PORTS: readonly string[] = [...PORT_ADAPTERS.keys()]

const identifier = (name: string): Expression => ({ kind: 'identifier', name })

const member = (object: Expression, property: string): Expression => ({ kind: 'member', object, property })

const call = (callee: Expression, args: readonly Expression[]): Expression => ({ kind: 'call', callee, arguments: args })

const text = (value: string): Expression => ({ kind: 'data', value })

const inline = (entries: readonly RecordEntry[]): Expression => ({ kind: 'record', layout: 'inline', entries })

const block = (entries: readonly RecordEntry[]): Expression => ({ kind: 'record', layout: 'multi-line', entries })

const texts = (values: readonly string[]): Expression => ({ kind: 'array', layout: 'inline', elements: values.map(text) })

const created = (from: NamedImport, args: readonly Expression[]): Expression => call(identifier(from.name), args)

const adaptersFor = (ports: readonly string[]): readonly (NamedImport & { readonly port: string })[] =>
  ports.flatMap(port => {
    const adapter = PORT_ADAPTERS.get(port)
    return adapter === undefined ? [] : [{ port, ...adapter }]
  })

const portsRecord = (ports: readonly string[]): Expression =>
  inline([{ key: 'ports', value: inline(adaptersFor(ports).map(adapter => ({ key: adapter.port, value: created(adapter, []) }))) }])

const createSdk = (mapping: CliMapping, ports: readonly string[]): Expression => {
  const config = mapping.globals.length === 0 && ports.length === 0 ? [] : [shapeExpression(configShape(mapping.globals))]
  return {
    kind: 'arrow',
    parameters: mapping.globals.length === 0 ? [] : [{ name: 'config' }],
    body: call(identifier(mapping.sdk.create), ports.length === 0 ? config : [...config, portsRecord(ports)]),
  }
}

const version = (packageName: string): Expression => ({
  kind: 'await',
  expression: call(
    member(
      created(VERSION_READER, [
        inline([
          {
            key: 'ports',
            value: inline([{ key: 'files', value: created(NODE_FILES, [inline([{ key: 'root', value: text(FILES_ROOT) }])]) }]),
          },
        ]),
      ]),
      'read',
    ),
    [
      block([
        { key: 'packageName', value: text(packageName) },
        {
          key: 'fromPath',
          value: call(member(call(identifier('fileURLToPath'), [member(member(identifier('import'), 'meta'), 'url')]), 'slice'), [
            { kind: 'data', value: FILES_ROOT.length },
          ]),
        },
      ]),
    ],
  ),
})

const globalsRecord = ({ globals }: CliMapping): Expression => {
  const entries = globals.map(global => ({
    key: nameIn(globals, global.field),
    value: inline([
      { key: 'flag', value: text(global.flag) },
      { key: 'env', value: text(global.env) },
      { key: 'type', value: text(global.type) },
    ]),
  }))
  return block(entries)
}

const inputEntry = (input: InputMapping): Expression => {
  switch (input.kind) {
    case 'positional':
      return inline([
        { key: 'kind', value: text(input.kind) },
        { key: 'type', value: text(input.type) },
      ])
    case 'option':
      return inline([
        { key: 'kind', value: text(input.kind) },
        { key: 'flag', value: text(input.flag) },
        { key: 'type', value: text(input.type) },
      ])
    case 'switch':
      return inline([
        { key: 'kind', value: text(input.kind) },
        { key: 'flag', value: text(input.flag) },
      ])
  }
}

const runArrow = (command: CommandMapping): Expression => ({
  kind: 'arrow',
  parameters: [{ name: 'sdk' }, ...(command.input.length === 0 ? [] : [{ name: 'input' }])],
  body: call(command.operation.reduce(member, identifier('sdk')), argumentShapes(command).map(shapeExpression)),
})

const commandCall = (command: CommandMapping): Expression =>
  call(identifier('command'), [
    block([
      { key: 'words', value: texts(command.words) },
      { key: 'input', value: block(command.input.map(input => ({ key: nameIn(command.input, input.field), value: inputEntry(input) }))) },
      { key: 'run', value: runArrow(command) },
      { key: 'output', value: text(command.output) },
      {
        key: 'exits',
        value: inline(
          Object.entries(command.exits).map(([kind, code]) => ({
            key: kind,
            value: created(FAILURE_CODE, [{ kind: 'data', value: code }]),
          })),
        ),
      },
    ]),
  ])

const runtime = (): Expression =>
  created(CREATE_RUNTIME, [
    inline([
      {
        key: 'ports',
        value: inline([
          { key: 'terminal', value: created(NODE_TERMINAL, []) },
          { key: 'process', value: created(NODE_PROCESS, []) },
        ]),
      },
    ]),
  ])

const mainInput = (mapping: CliMapping, packageName: string, ports: readonly string[]): Expression =>
  block([
    { key: 'argv', value: call(member(member(identifier('process'), 'argv'), 'slice'), [{ kind: 'data', value: 2 }]) },
    { key: 'env', value: member(identifier('process'), 'env') },
    { key: 'version', value: version(packageName) },
    { key: 'opencli', value: identifier('opencli') },
    { key: 'globals', value: globalsRecord(mapping) },
    { key: 'createSdk', value: createSdk(mapping, ports) },
    {
      key: 'commands',
      value: {
        kind: 'arrow',
        parameters: [{ name: 'command' }],
        body: { kind: 'array', layout: 'multi-line', elements: mapping.commands.map(commandCall) },
      },
    },
  ])

const compared = (left: string, right: string): number => {
  if (left === right) return 0
  return left < right ? -1 : 1
}

const importsOf = (named: readonly NamedImport[]): readonly ImportDeclaration[] =>
  [...new Set(named.map(entry => entry.from))].sort(compared).map(from => ({
    from,
    default: { kind: 'none' },
    names: [...new Set(named.filter(entry => entry.from === from).map(entry => entry.name))].sort(compared).map(name => ({ name })),
    attributes: [],
  }))

const packageImports = (mapping: CliMapping, ports: readonly string[]): readonly ImportDeclaration[] =>
  importsOf([
    CREATE_RUNTIME,
    ...(mapping.commands.some(command => Object.keys(command.exits).length > 0) ? [FAILURE_CODE] : []),
    VERSION_READER,
    NODE_FILES,
    NODE_PROCESS,
    NODE_TERMINAL,
    ...adaptersFor(ports),
    { from: mapping.sdk.package, name: mapping.sdk.create },
  ])

export const cliSource = (mapping: CliMapping, packageName: string, ports: readonly string[]): string => {
  const source = renderTypeScriptSource({
    imports: [
      [
        { from: 'node:process', default: { kind: 'default', name: 'process' }, names: [], attributes: [] },
        { from: 'node:url', default: { kind: 'none' }, names: [{ name: 'fileURLToPath' }], attributes: [] },
      ],
      packageImports(mapping, ports),
      [
        {
          from: `./${OPENCLI_PATH}`,
          default: { kind: 'default', name: 'opencli' },
          names: [],
          attributes: [{ key: 'type', value: 'json' }],
        },
      ],
    ],
    declarations: [
      {
        kind: 'expression',
        expression: { kind: 'await', expression: call(member(runtime(), 'main'), [mainInput(mapping, packageName, ports)]) },
      },
    ],
  })
  return `${INTERPRETER}\n${source}`
}
