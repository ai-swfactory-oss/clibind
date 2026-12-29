import { type FileEntry, joinPath, type Tree } from '@ai-swfactory-oss/files'
import { compileProject } from '@ai-swfactory-oss/typescript'

import { globalLabelOf, inputLabelOf, labelOf } from './check-mapping'
import type { CliMapping, CommandMapping } from './mapping'
import { headOf } from './path-segments'
import { argumentShapes, configShape, constantTypeOf, inputTypeOf, shapeType } from './shape'
import { STANDARD_TYPES } from './standard-types'
import { isStreamForm } from './stream-form'

export type SdkCheck<P extends string> =
  | { readonly kind: 'fits'; readonly ports: readonly P[] }
  | { readonly kind: 'differs'; readonly messages: readonly string[] }

interface TypeCheck {
  readonly line: string
  readonly message: (detail: string) => string
}

type Stages = readonly (readonly TypeCheck[])[]

interface LineFailure {
  readonly line: string
  readonly detail: string
}

const CHECK_MODULE = 'clibind-check.ts'

const CHECK_CONFIG = 'clibind-check.tsconfig.json'

const LIB_DIRECTORY = 'clibind-check-lib'

const CONFIG_TEXT = JSON.stringify({
  compilerOptions: {
    target: 'es2022',
    module: 'esnext',
    moduleResolution: 'bundler',
    customConditions: ['source'],
    allowImportingTsExtensions: true,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
  },
})

const LIB_FILE = 'lib.es2022.full.d.ts'

const HELPERS = [
  'type Failure = { readonly kind: string; readonly message: string }',
  'type Ok<T> = { readonly ok: true; readonly value: T }',
  'type Err<E> = { readonly ok: false; readonly error: E }',
  'type Must<A extends E, E> = A',
  "type Sdk = Extract<ReturnType<typeof create>, { readonly ok: true }>['value']",
  'type OptionsOf<F> = F extends (config: never, options: infer O) => unknown ? O : never',
  'type PortsOf<O> = O extends { readonly ports: infer P } ? P : {}',
  'type Ports = PortsOf<OptionsOf<typeof create>>',
  'type ItemOf<S> = S extends AsyncIterable<infer R> ? R : never',
]

const encoder = new TextEncoder()

const textFile = (path: string, text: string): FileEntry => ({
  path,
  kind: 'file',
  content: encoder.encode(text),
  executable: false,
  links: 1,
})

const headlineOf = (message: string): string => headOf(message.split('\n'))

const failuresOf = (tree: Tree, directory: string, lines: readonly string[]): readonly LineFailure[] => {
  const path = joinPath(directory, CHECK_MODULE)
  const config = joinPath(directory, CHECK_CONFIG)
  const { diagnostics } = compileProject(
    {
      entries: [
        ...tree.entries,
        textFile(path, `${lines.join('\n')}\n`),
        textFile(config, CONFIG_TEXT),
        textFile(`${LIB_DIRECTORY}/${LIB_FILE}`, STANDARD_TYPES),
      ],
    },
    { tsconfig: config, libDirectory: LIB_DIRECTORY, outDir: null, rootNames: [path] },
  )
  return diagnostics.flatMap(({ file, start, message }) =>
    file === path && start !== null ? lines.slice(start.line - 1, start.line).map(line => ({ line, detail: headlineOf(message) })) : [],
  )
}

const failuresAt = (failures: readonly LineFailure[], line: string): readonly LineFailure[] =>
  failures.filter(failure => failure.line === line)

const messagesOf = (stages: Stages, failures: readonly LineFailure[]): readonly string[] => {
  for (const stage of stages) {
    const messages = stage.flatMap(check =>
      failuresAt(failures, check.line)
        .slice(0, 1)
        .map(({ detail }) => check.message(detail)),
    )
    if (messages.length > 0) return messages
  }
  return []
}

const linesOf = (stages: Stages): readonly string[] => stages.flatMap(stage => stage.map(check => check.line))

const indexed = (base: string, path: readonly string[]): string =>
  path.reduce((type, segment, index) => (index === 0 ? `${type}['${segment}']` : `NonNullable<${type}>['${segment}']`), base)

const within = (base: string, path: readonly string[]): string => (path.length === 0 ? base : indexed(`NonNullable<${base}>`, path))

const importCheck = ({ sdk }: CliMapping): TypeCheck => ({
  line: `import type { ${sdk.create} as create } from '${sdk.package}'`,
  message: detail => `the sdk ${sdk.package} has no readable export ${sdk.create}: ${detail}`,
})

const createdCheck = ({ sdk }: CliMapping): TypeCheck => ({
  line: 'type Created = Must<ReturnType<typeof create>, Ok<unknown> | Err<Failure>>',
  message: detail => `the sdk's ${sdk.create} must return Result<Sdk, F> with kind and message in F: ${detail}`,
})

const portLine = (port: string): string => `type Takes_${port} = Must<'${port}', keyof Ports>`

const portsCheck = (known: readonly string[]): TypeCheck => ({
  line: `type OtherPorts = Must<Exclude<keyof Ports, ${known.map(port => `'${port}'`).join(' | ')}>, never>`,
  message: detail => `the sdk takes a port that has no known adapter: ${detail}`,
})

const reportChecks = ({ sdk: { create, report } }: CliMapping): readonly TypeCheck[] =>
  report.kind === 'none'
    ? []
    : [
        {
          line: `type Report = ${within('OptionsOf<typeof create>', [report.name])}`,
          message: () => `the mapping reports to the option ${report.name}, which the sdk's ${create} does not take`,
        },
        {
          line: 'type ReportValue = Must<(message: string) => void, Report>',
          message: detail => `the option ${report.name} of the sdk's ${create} cannot take the reported messages: ${detail}`,
        },
      ]

const CONFIG = 'Parameters<typeof create>[0]'

const globalStages = (mapping: CliMapping): Stages => [
  mapping.globals.flatMap((global, index): readonly TypeCheck[] => {
    const field = `Global${String(index)}`
    const name = global.field.join('.')
    return [
      {
        line: `type ${field} = ${within(CONFIG, global.field)}`,
        message: () => `${globalLabelOf(global)} fills the field ${name}, which the sdk's config does not have`,
      },
      {
        line: `type ${field}Value = Must<${inputTypeOf(global)},${field}>`,
        message: detail => `${globalLabelOf(global)} cannot fill the field ${name}: ${detail}`,
      },
    ]
  }),
  mapping.globals.length === 0
    ? []
    : [
        {
          line: `type Config = Must<${shapeType(configShape(mapping.globals))}, ${CONFIG}>`,
          message: detail => `the global options do not fill the sdk's config: ${detail}`,
        },
      ],
]

const fieldBase = (command: CommandMapping, operation: string, field: readonly string[]): string => {
  if (command.arguments.length === 0) return within(`Parameters<${operation}>[0]`, field)
  return within(`Parameters<${operation}>[${String(command.arguments.indexOf(headOf(field)))}]`, field.slice(1))
}

const returnedCheck = (command: CommandMapping, operation: string, returned: string): TypeCheck => {
  const names = `${labelOf(command)} names the operation ${command.operation.join('.')}`
  return isStreamForm(command.output)
    ? {
        line: `type ${returned} = Must<ReturnType<${operation}>, AsyncIterable<Ok<unknown> | Err<Failure>>>`,
        message: detail => `${names}, which must return AsyncIterable<Result<T, F>> for a stream, with kind and message in F: ${detail}`,
      }
    : {
        line: `type ${returned} = Must<ReturnType<${operation}>, Promise<Ok<unknown> | Err<Failure>>>`,
        message: detail => `${names}, which must return Promise<Result<T, F>> with kind and message in F: ${detail}`,
      }
}

const printedChecks = (command: CommandMapping, id: string, result: string): readonly TypeCheck[] => {
  const label = labelOf(command)
  const operationName = command.operation.join('.')
  const value = `Extract<${result}, { readonly ok: true }>['value']`
  switch (command.output) {
    case 'lines':
      return [
        {
          line: `type Lines${id} = Must<${value}, readonly string[]>`,
          message: detail => `${label} prints lines, but the operation ${operationName} does not return a list of strings: ${detail}`,
        },
      ]
    case 'line-stream':
      return [
        {
          line: `type Lines${id} = Must<${value}, string>`,
          message: detail => `${label} prints a stream of lines, but an item of the operation ${operationName} is not a string: ${detail}`,
        },
      ]
    case 'json':
    case 'json-stream':
    case 'exit-code':
      return []
  }
}

const commandStages = (command: CommandMapping, index: number): Stages => {
  const id = String(index)
  const label = labelOf(command)
  const operationName = command.operation.join('.')
  const operation = `Operation${id}`
  const returned = `Returned${id}`
  const result = `${isStreamForm(command.output) ? 'ItemOf' : 'Awaited'}<${returned}>`
  const fills = [
    ...command.input.map(input => ({ filler: inputLabelOf(command, input), field: input.field, type: inputTypeOf(input) })),
    ...command.constants.map(constant => ({ filler: label, field: constant.field, type: constantTypeOf(constant) })),
  ]
  return [
    [
      {
        line: `type ${operation} = ${indexed('Sdk', command.operation)}`,
        message: () => `${label} names the operation ${operationName}, which the sdk does not have`,
      },
    ],
    [returnedCheck(command, operation, returned)],
    [
      ...fills.flatMap(({ filler, field, type }, at): readonly TypeCheck[] => {
        const name = field.join('.')
        const fieldType = `Field${id}_${String(at)}`
        return [
          {
            line: `type ${fieldType} = ${fieldBase(command, operation, field)}`,
            message: () => `${label} fills the field ${name}, which the operation ${operationName} does not take`,
          },
          {
            line: `type ${fieldType}Value = Must<${type}, ${fieldType}>`,
            message: detail => `${filler} cannot fill the field ${name}: ${detail}`,
          },
        ]
      }),
      ...Object.keys(command.exits).map(
        (kind, at): TypeCheck => ({
          line: `type Exit${id}_${String(at)} = Must<${JSON.stringify(kind)}, Extract<${result}, { readonly ok: false }>['error']['kind']>`,
          message: () => `${label} declares an exit code for the failure ${kind}, which the operation ${operationName} cannot return`,
        }),
      ),
      ...printedChecks(command, id, result),
    ],
    [
      {
        line: `type Arguments${id} = Must<[${argumentShapes(command).map(shapeType).join(', ')}], Parameters<${operation}>>`,
        message: detail => `${label} does not fill what the operation ${operationName} takes: ${detail}`,
      },
    ],
  ]
}

export const checkSdk = <P extends string>(tree: Tree, directory: string, mapping: CliMapping, knownPorts: readonly P[]): SdkCheck<P> => {
  const sdkStages: Stages = [
    [importCheck(mapping)],
    [createdCheck(mapping)],
    [portsCheck(knownPorts)],
    reportChecks(mapping),
    ...globalStages(mapping),
  ]
  const commands = mapping.commands.map(commandStages)
  const failures = failuresOf(tree, directory, [
    ...linesOf(sdkStages),
    ...HELPERS,
    ...knownPorts.map(portLine),
    ...commands.flatMap(linesOf),
  ])
  const sdkMessages = messagesOf(sdkStages, failures)
  if (sdkMessages.length > 0) return { kind: 'differs', messages: sdkMessages }
  const messages = commands.flatMap(stages => messagesOf(stages, failures))
  if (messages.length > 0) return { kind: 'differs', messages }
  return { kind: 'fits', ports: knownPorts.filter(port => failuresAt(failures, portLine(port)).length === 0) }
}
