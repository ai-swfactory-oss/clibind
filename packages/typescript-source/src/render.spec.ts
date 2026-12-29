import { describe, expect, it } from 'vitest'

import type {
  ArrowExpression,
  ConstDeclaration,
  FunctionDeclaration,
  ImportDeclaration,
  ImportSpecifier,
  ModuleDescription,
  TypeAnnotation,
} from './description'
import { renderModule } from './render'

const MODULE: ModuleDescription = { header: { kind: 'none' }, imports: [], declarations: [] }

const INFERRED: TypeAnnotation = { kind: 'inferred' }

const CONST: Pick<ConstDeclaration, 'kind' | 'exported' | 'type'> = { kind: 'const', exported: false, type: INFERRED }

const EXPORTED: Pick<ConstDeclaration, 'kind' | 'exported' | 'type'> = { kind: 'const', exported: true, type: INFERRED }

const FUNCTION: Omit<FunctionDeclaration, 'name' | 'body'> = {
  kind: 'function',
  exported: false,
  async: false,
  parameters: [],
  returnType: INFERRED,
}

const ARROW: Omit<ArrowExpression, 'body'> = { kind: 'arrow', async: false, parameters: [], returnType: INFERRED }

const IMPORT: Omit<ImportDeclaration, 'from'> = { typeOnly: false, default: { kind: 'none' }, names: [], attributes: [] }

const NAMED: Omit<ImportSpecifier, 'name'> = { alias: { kind: 'none' }, typeOnly: false }

describe('rendering expressions', () => {
  it('a binary expression renders its left operand, operator and right operand, parenthesizing a nested binary operand', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            ...CONST,
            name: 'both',
            value: {
              kind: 'binary',
              operator: '&&',
              left: {
                kind: 'binary',
                operator: '===',
                left: { kind: 'identifier', name: 'a' },
                right: { kind: 'identifier', name: 'b' },
              },
              right: {
                kind: 'binary',
                operator: '!==',
                left: { kind: 'identifier', name: 'c' },
                right: { kind: 'identifier', name: 'd' },
              },
            },
          },
        ],
      }),
    ).toBe('const both = (a === b) && (c !== d)\n')
  })

  it('a conditional expression renders as condition ? whenTrue : whenFalse', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            ...CONST,
            name: 'port',
            value: {
              kind: 'conditional',
              condition: { kind: 'identifier', name: 'ready' },
              whenTrue: { kind: 'identifier', name: 'open' },
              whenFalse: { kind: 'identifier', name: 'closed' },
            },
          },
        ],
      }),
    ).toBe('const port = ready ? open : closed\n')
  })

  it('a typeof expression renders as typeof followed by its operand', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [{ ...CONST, name: 'kind', value: { kind: 'typeof', operand: { kind: 'identifier', name: 'value' } } }],
      }),
    ).toBe('const kind = typeof value\n')
  })

  it('an expression statement holding an assignment renders target = value', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            kind: 'expression',
            expression: {
              kind: 'assign',
              target: { kind: 'member', object: { kind: 'identifier', name: 'process' }, property: 'exitCode' },
              value: { kind: 'await', expression: { kind: 'call', callee: { kind: 'identifier', name: 'main' }, arguments: [] } },
            },
          },
        ],
      }),
    ).toBe('process.exitCode = await main()\n')
  })

  it('renders a regexp literal from its pattern and flags', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          { ...EXPORTED, name: 'total', value: { kind: 'regexp', pattern: 'Total: \\d+', flags: 'iu' } },
          { ...CONST, name: 'plain', value: { kind: 'regexp', pattern: 'a.b', flags: '' } },
        ],
      }),
    ).toBe(`export const total = /Total: \\d+/iu

const plain = /a.b/
`)
  })

  it('renders an identifier reference inside a record and inside an array', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            ...EXPORTED,
            name: 'site',
            value: {
              kind: 'call',
              callee: { kind: 'identifier', name: 'defineSite' },
              arguments: [
                {
                  kind: 'record',
                  layout: 'inline',
                  entries: [
                    {
                      key: 'pages',
                      value: {
                        kind: 'array',
                        layout: 'inline',
                        elements: [
                          { kind: 'identifier', name: 'InvoiceListPage' },
                          { kind: 'identifier', name: 'AdminPage' },
                        ],
                      },
                    },
                    { key: 'home', value: { kind: 'identifier', name: 'AdminPage' } },
                  ],
                },
              ],
            },
          },
        ],
      }),
    ).toBe(`export const site = defineSite({ pages: [InvoiceListPage, AdminPage], home: AdminPage })
`)
  })

  it('renders inline objects and arrays on one line with no trailing comma, and multi-line ones one entry per line', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            ...EXPORTED,
            name: 'inline',
            value: {
              kind: 'record',
              layout: 'inline',
              entries: [
                { key: 'selector', value: { kind: 'data', value: 'a' } },
                {
                  key: 'tags',
                  value: {
                    kind: 'array',
                    layout: 'inline',
                    elements: [
                      { kind: 'data', value: 'x' },
                      { kind: 'data', value: 'y' },
                    ],
                  },
                },
                { key: 'empty', value: { kind: 'record', layout: 'inline', entries: [] } },
                { key: 'none', value: { kind: 'array', layout: 'inline', elements: [] } },
              ],
            },
          },
          {
            ...EXPORTED,
            name: 'spread',
            value: {
              kind: 'record',
              layout: 'multi-line',
              entries: [
                { key: 'name', value: { kind: 'data', value: 'run' } },
                {
                  key: 'list',
                  value: {
                    kind: 'array',
                    layout: 'multi-line',
                    elements: [
                      { kind: 'data', value: 'one' },
                      { kind: 'identifier', name: 'two' },
                    ],
                  },
                },
              ],
            },
          },
        ],
      }),
    ).toBe(`export const inline = { selector: 'a', tags: ['x', 'y'], empty: {}, none: [] }

export const spread = {
  name: 'run',
  list: [
    'one',
    two,
  ],
}
`)
  })
})

describe('rendering calls and arrows as prettier lays them out', () => {
  it('a call with a multi-line argument before its last puts every argument on its own line', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            kind: 'expression',
            expression: {
              kind: 'call',
              callee: { kind: 'identifier', name: 'command' },
              arguments: [
                { kind: 'data', value: { name: 'run' } },
                {
                  ...ARROW,
                  parameters: [
                    { name: 'sdk', type: INFERRED },
                    { name: 'input', type: INFERRED },
                  ],
                  body: { kind: 'expression', expression: { kind: 'identifier', name: 'input' } },
                },
              ],
            },
          },
        ],
      }),
    ).toBe(`command(
  {
    name: 'run',
  },
  (sdk, input) => input,
)
`)
  })

  it('a call whose promise nobody waits for renders after void', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            kind: 'expression',
            expression: {
              kind: 'void',
              expression: { kind: 'call', callee: { kind: 'identifier', name: 'main' }, arguments: [] },
            },
          },
        ],
      }),
    ).toBe('void main()\n')
  })

  it('a call whose last argument alone is multi-line keeps its arguments in one row', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            kind: 'expression',
            expression: {
              kind: 'call',
              callee: { kind: 'identifier', name: 'get' },
              arguments: [
                { kind: 'identifier', name: 'id' },
                { kind: 'data', value: { details: true } },
              ],
            },
          },
        ],
      }),
    ).toBe(`get(id, {
  details: true,
})
`)
  })

  it('an arrow whose body is a multi-line call starts the body on its own line, and one parameter with no type has no parentheses', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            ...CONST,
            name: 'open',
            value: {
              ...ARROW,
              parameters: [{ name: 'config', type: INFERRED }],
              body: {
                kind: 'expression',
                expression: {
                  kind: 'call',
                  callee: { kind: 'identifier', name: 'create' },
                  arguments: [
                    {
                      kind: 'record',
                      layout: 'multi-line',
                      entries: [{ key: 'account', value: { kind: 'identifier', name: 'config' } }],
                    },
                  ],
                },
              },
            },
          },
        ],
      }),
    ).toBe(`const open = config =>
  create({
    account: config,
  })
`)
  })
})

describe('rendering data', () => {
  it('an-exported-const-renders-its-data-value-as-a-literal', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            ...EXPORTED,
            name: 'config',
            value: {
              kind: 'data',
              value: {
                name: 'clibind',
                count: 3,
                ratio: -1.5,
                enabled: true,
                disabled: false,
                missing: null,
                tags: ['run', 2, [], {}],
                nested: { empty: [], deeper: { flag: true } },
              },
            },
          },
        ],
      }),
    ).toBe(`export const config = {
  name: 'clibind',
  count: 3,
  ratio: -1.5,
  enabled: true,
  disabled: false,
  missing: null,
  tags: [
    'run',
    2,
    [],
    {},
  ],
  nested: {
    empty: [],
    deeper: {
      flag: true,
    },
  },
}
`)
  })

  it('string-literals-and-keys-are-escaped', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            ...EXPORTED,
            name: 'escaped',
            value: {
              kind: 'data',
              value: {
                'kebab-key': "it's",
                '1st': 'back\\slash',
                valid_$Key: 'line\nbreak\r\tend',
                é: 'café ☃',
                'say "hi"': 'quote " stays',
              },
            },
          },
        ],
      }),
    ).toBe(`export const escaped = {
  'kebab-key': 'it\\'s',
  '1st': 'back\\\\slash',
  valid_$Key: 'line\\nbreak\\r\\tend',
  '\\u00e9': 'caf\\u00e9 \\u2603',
  'say "hi"': 'quote " stays',
}
`)
  })
})

describe('rendering declarations and statements', () => {
  it('an if statement renders its then block, and an else block only when otherwise is else', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            ...FUNCTION,
            name: 'check',
            parameters: [{ name: 'value', type: INFERRED }],
            body: [
              {
                kind: 'if',
                condition: { kind: 'identifier', name: 'ready' },
                then: [{ kind: 'return', value: { kind: 'value', expression: { kind: 'identifier', name: 'value' } } }],
                otherwise: {
                  kind: 'else',
                  statements: [{ kind: 'return', value: { kind: 'value', expression: { kind: 'data', value: null } } }],
                },
              },
              {
                kind: 'if',
                condition: { kind: 'identifier', name: 'done' },
                then: [{ kind: 'return', value: { kind: 'none' } }],
                otherwise: { kind: 'none' },
              },
            ],
          },
        ],
      }),
    ).toBe(`function check(value) {
  if (ready) {
    return value
  } else {
    return null
  }
  if (done) {
    return
  }
}
`)
  })

  it('a-const-renders-its-type-reference', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            ...EXPORTED,
            name: 'bindings',
            type: {
              kind: 'typed',
              reference: {
                name: 'Record',
                arguments: [
                  { name: 'string', arguments: [] },
                  { name: 'Binding', arguments: [] },
                ],
              },
            },
            value: { kind: 'data', value: {} },
          },
          {
            ...CONST,
            name: 'limit',
            type: { kind: 'typed', reference: { name: 'Limit', arguments: [] } },
            value: { kind: 'data', value: 10 },
          },
        ],
      }),
    ).toBe(`export const bindings: Record<string, Binding> = {}

const limit: Limit = 10
`)
  })

  it('an-exported-function-renders-its-signature-and-body', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            ...FUNCTION,
            name: 'run',
            exported: true,
            async: true,
            parameters: [
              {
                name: 'argv',
                type: { kind: 'typed', reference: { name: 'ReadonlyArray', arguments: [{ name: 'string', arguments: [] }] } },
              },
              { name: 'options', type: { kind: 'typed', reference: { name: 'Options', arguments: [] } } },
            ],
            returnType: { kind: 'typed', reference: { name: 'Promise', arguments: [{ name: 'void', arguments: [] }] } },
            body: [
              {
                kind: 'expression',
                expression: {
                  kind: 'call',
                  callee: { kind: 'identifier', name: 'start' },
                  arguments: [
                    { kind: 'identifier', name: 'argv' },
                    { kind: 'identifier', name: 'options' },
                  ],
                },
              },
            ],
          },
          { ...FUNCTION, name: 'noop', body: [] },
        ],
      }),
    ).toBe(`export async function run(argv: ReadonlyArray<string>, options: Options): Promise<void> {
  start(argv, options)
}

function noop() {}
`)
  })

  it('call-member-await-arrow-and-return-render', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            ...FUNCTION,
            name: 'main',
            exported: true,
            async: true,
            body: [
              {
                ...CONST,
                name: 'program',
                value: {
                  kind: 'call',
                  callee: { kind: 'member', object: { kind: 'identifier', name: 'commander' }, property: 'createCommand' },
                  arguments: [{ kind: 'data', value: 'clibind' }],
                },
              },
              {
                kind: 'expression',
                expression: {
                  kind: 'call',
                  callee: { kind: 'identifier', name: 'register' },
                  arguments: [{ kind: 'data', value: { name: 'run' } }],
                },
              },
              {
                ...CONST,
                name: 'load',
                value: {
                  ...ARROW,
                  async: true,
                  returnType: { kind: 'typed', reference: { name: 'Promise', arguments: [{ name: 'Config', arguments: [] }] } },
                  body: {
                    kind: 'block',
                    statements: [
                      {
                        kind: 'return',
                        value: {
                          kind: 'value',
                          expression: {
                            kind: 'await',
                            expression: {
                              kind: 'call',
                              callee: { kind: 'identifier', name: 'read' },
                              arguments: [{ ...ARROW, body: { kind: 'expression', expression: { kind: 'data', value: {} } } }],
                            },
                          },
                        },
                      },
                    ],
                  },
                },
              },
              { kind: 'return', value: { kind: 'none' } },
            ],
          },
        ],
      }),
    ).toBe(`export async function main() {
  const program = commander.createCommand('clibind')
  register({
    name: 'run',
  })
  const load = async (): Promise<Config> => {
    return await read(() => ({}))
  }
  return
}
`)
  })

  it('renders a class that extends a type, with readonly members whose initialisers reference this', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          {
            kind: 'class',
            name: 'InvoicePage',
            exported: true,
            heritage: {
              kind: 'extends',
              expression: {
                kind: 'call',
                callee: { kind: 'identifier', name: 'definePage' },
                arguments: [
                  { kind: 'record', layout: 'multi-line', entries: [{ key: 'url', value: { kind: 'data', value: '/invoices' } }] },
                ],
              },
            },
            members: [
              {
                name: 'total',
                readonly: true,
                value: {
                  kind: 'call',
                  callee: { kind: 'member', object: { kind: 'member', object: { kind: 'this' }, property: 'define' }, property: 'text' },
                  arguments: [{ kind: 'data', value: '#total' }],
                },
              },
              { name: 'count', readonly: false, value: { kind: 'data', value: 0 } },
            ],
          },
          { kind: 'class', name: 'Plain', exported: false, heritage: { kind: 'none' }, members: [] },
        ],
      }),
    ).toBe(`export class InvoicePage extends definePage({
  url: '/invoices',
}) {
  readonly total = this.define.text('#total')
  count = 0
}

class Plain {}
`)
  })

  it('renders a top-level expression statement in module order', () => {
    expect(
      renderModule({
        ...MODULE,
        declarations: [
          { ...CONST, name: 'first', value: { kind: 'data', value: 1 } },
          {
            kind: 'expression',
            expression: {
              kind: 'call',
              callee: { kind: 'identifier', name: 'describe' },
              arguments: [
                { kind: 'data', value: 'identity' },
                { ...ARROW, body: { kind: 'block', statements: [] } },
              ],
            },
          },
          { ...CONST, name: 'last', value: { kind: 'data', value: 2 } },
        ],
      }),
    ).toBe(`const first = 1

describe('identity', () => {})

const last = 2
`)
  })
})

describe('rendering imports and the header', () => {
  it('an import declaration with a default import renders import name from the module', () => {
    expect(
      renderModule({
        ...MODULE,
        imports: [
          [
            { ...IMPORT, from: './binding', default: { kind: 'default', name: 'binding' } },
            { ...IMPORT, from: 'commander', default: { kind: 'default', name: 'commander' }, names: [{ ...NAMED, name: 'Command' }] },
          ],
        ],
      }),
    ).toBe("import binding from './binding'\nimport commander, { Command } from 'commander'\n")
  })

  it('an import declaration with attributes renders a with clause after the module specifier, and one without attributes renders none', () => {
    expect(
      renderModule({
        ...MODULE,
        imports: [
          [
            {
              ...IMPORT,
              from: './cli.binding.json',
              default: { kind: 'default', name: 'binding' },
              attributes: [{ key: 'type', value: 'json' }],
            },
            { ...IMPORT, from: './plain', default: { kind: 'default', name: 'plain' } },
          ],
        ],
      }),
    ).toBe("import binding from './cli.binding.json' with { type: 'json' }\nimport plain from './plain'\n")
  })

  it('named-imports-render-with-their-aliases', () => {
    expect(
      renderModule({
        ...MODULE,
        imports: [
          [
            {
              ...IMPORT,
              from: 'commander',
              names: [
                { ...NAMED, name: 'Command' },
                { ...NAMED, name: 'Option', alias: { kind: 'alias', name: 'CliOption' } },
              ],
            },
          ],
        ],
      }),
    ).toBe("import { Command, Option as CliOption } from 'commander'\n")
  })

  it('type-only-imports-render-as-import-type', () => {
    expect(
      renderModule({
        ...MODULE,
        imports: [
          [
            { ...IMPORT, from: './types', typeOnly: true, names: [{ ...NAMED, name: 'Shape' }] },
            {
              ...IMPORT,
              from: './mixed',
              names: [
                { ...NAMED, name: 'value' },
                { ...NAMED, name: 'Options', typeOnly: true },
              ],
            },
          ],
        ],
      }),
    ).toBe("import type { Shape } from './types'\nimport { value, type Options } from './mixed'\n")
  })

  it('renders import groups with one blank line between groups', () => {
    expect(
      renderModule({
        ...MODULE,
        imports: [
          [{ ...IMPORT, from: '@ai-swfactory/pome-runtime', names: [{ ...NAMED, name: 'definePage' }] }],
          [],
          [
            { ...IMPORT, from: './InvoicePage', names: [{ ...NAMED, name: 'InvoicePage' }] },
            { ...IMPORT, from: './site', names: [{ ...NAMED, name: 'site' }] },
          ],
        ],
        declarations: [{ ...EXPORTED, name: 'pages', value: { kind: 'identifier', name: 'site' } }],
      }),
    ).toBe(`import { definePage } from '@ai-swfactory/pome-runtime'

import { InvoicePage } from './InvoicePage'
import { site } from './site'

export const pages = site
`)
  })

  it('a-header-comment-renders-first', () => {
    expect(
      renderModule({
        header: { kind: 'header', text: 'Generated by clibind.\nDo not edit.' },
        imports: [[{ ...IMPORT, from: 'commander', names: [{ ...NAMED, name: 'Command' }] }]],
        declarations: [{ ...EXPORTED, name: 'name', value: { kind: 'data', value: 'clibind' } }],
      }),
    ).toBe(`// Generated by clibind.
// Do not edit.

import { Command } from 'commander'

export const name = 'clibind'
`)
  })
})
