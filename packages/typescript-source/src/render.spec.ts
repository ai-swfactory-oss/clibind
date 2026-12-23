import { describe, expect, it } from 'vitest'

import type { DataValue, Expression } from './description'
import { renderModule } from './render'

describe('renderModule', () => {
  it('a binary expression renders its left operand, operator and right operand, parenthesizing a nested binary operand', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'const',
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
    })

    expect(source).toBe('const both = (a === b) && (c !== d)\n')
  })
})

describe('renderModule', () => {
  it('a conditional expression renders as condition ? whenTrue : whenFalse', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'const',
          name: 'port',
          value: {
            kind: 'conditional',
            condition: { kind: 'identifier', name: 'ready' },
            whenTrue: { kind: 'identifier', name: 'open' },
            whenFalse: { kind: 'identifier', name: 'closed' },
          },
        },
      ],
    })

    expect(source).toBe('const port = ready ? open : closed\n')
  })
})

describe('renderModule', () => {
  it('a typeof expression renders as typeof followed by its operand', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'const',
          name: 'kind',
          value: { kind: 'typeof', operand: { kind: 'identifier', name: 'value' } },
        },
      ],
    })

    expect(source).toBe('const kind = typeof value\n')
  })
})

describe('renderModule', () => {
  it('an expression statement holding an assignment renders target = value', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'expression',
          expression: {
            kind: 'assign',
            target: { kind: 'member', object: { kind: 'identifier', name: 'process' }, property: 'exitCode' },
            value: {
              kind: 'await',
              expression: { kind: 'call', callee: { kind: 'identifier', name: 'main' }, arguments: [] },
            },
          },
        },
      ],
    })

    expect(source).toBe('process.exitCode = await main()\n')
  })
})

describe('renderModule', () => {
  it('an if statement renders its then block, and an else block only when otherwise is else', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'function',
          name: 'check',
          parameters: [{ name: 'value' }],
          body: [
            {
              kind: 'if',
              condition: { kind: 'identifier', name: 'ready' },
              then: [{ kind: 'return', value: { kind: 'identifier', name: 'value' } }],
              otherwise: { kind: 'else', statements: [{ kind: 'return', value: { kind: 'data', value: null } }] },
            },
            {
              kind: 'if',
              condition: { kind: 'identifier', name: 'done' },
              then: [{ kind: 'return' }],
              otherwise: { kind: 'none' },
            },
          ],
        },
      ],
    })

    expect(source).toBe(
      `function check(value) {
  if (ready) {
    return value
  } else {
    return null
  }
  if (done) {
    return
  }
}
`,
    )
  })
})

describe('renderModule', () => {
  it('an import declaration with a default import renders import name from the module', () => {
    const source = renderModule({
      imports: [
        [
          { from: './binding', default: { kind: 'default', name: 'binding' }, names: [], attributes: [] },
          { from: 'commander', default: { kind: 'default', name: 'commander' }, names: [{ name: 'Command' }], attributes: [] },
        ],
      ],
    })

    expect(source).toBe("import binding from './binding'\nimport commander, { Command } from 'commander'\n")
  })
})

describe('renderModule', () => {
  it('an import declaration with attributes renders a with clause after the module specifier, and one without attributes renders none', () => {
    const source = renderModule({
      imports: [
        [
          {
            from: './cli.binding.json',
            default: { kind: 'default', name: 'binding' },
            names: [],
            attributes: [{ key: 'type', value: 'json' }],
          },
          { from: './plain', default: { kind: 'default', name: 'plain' }, names: [], attributes: [] },
        ],
      ],
    })

    expect(source).toBe("import binding from './cli.binding.json' with { type: 'json' }\nimport plain from './plain'\n")
  })
})

const identifier = (name: string): Expression => ({ kind: 'identifier', name })

const data = (value: DataValue): Expression => ({ kind: 'data', value })

const member = (object: Expression, property: string): Expression => ({ kind: 'member', object, property })

const call = (callee: Expression, ...args: readonly Expression[]): Expression => ({
  kind: 'call',
  callee,
  arguments: args,
})

describe('renderModule', () => {
  it('named-imports-render-with-their-aliases', () => {
    const source = renderModule({
      imports: [
        [
          {
            default: { kind: 'none' },
            attributes: [],
            from: 'commander',
            names: [{ name: 'Command' }, { name: 'Option', alias: 'CliOption' }],
          },
          { default: { kind: 'none' }, attributes: [], from: './later', names: [{ name: 'zeta' }, { name: 'alpha', alias: 'first' }] },
        ],
      ],
    })

    expect(source).toBe(`import { Command, Option as CliOption } from 'commander'
import { zeta, alpha as first } from './later'
`)
  })

  it('type-only-imports-render-as-import-type', () => {
    const source = renderModule({
      imports: [
        [
          {
            default: { kind: 'none' },
            attributes: [],
            from: './types',
            typeOnly: true,
            names: [{ name: 'Shape' }, { name: 'Binding', alias: 'CliBinding' }],
          },
          { default: { kind: 'none' }, attributes: [], from: './mixed', names: [{ name: 'value' }, { name: 'Options', typeOnly: true }] },
        ],
      ],
    })

    expect(source).toBe(
      `import type { Shape, Binding as CliBinding } from './types'
import { value, type Options } from './mixed'
`,
    )
  })

  it('an-exported-const-renders-its-data-value-as-a-literal', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'const',
          name: 'config',
          exported: true,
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
    })

    expect(source).toBe(
      `export const config = {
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
`,
    )
  })

  it('string-literals-and-keys-are-escaped', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'const',
          name: 'escaped',
          exported: true,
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
    })

    expect(source).toBe(
      `export const escaped = {
  'kebab-key': 'it\\'s',
  '1st': 'back\\\\slash',
  valid_$Key: 'line\\nbreak\\r\\tend',
  '\\u00e9': 'caf\\u00e9 \\u2603',
  'say "hi"': 'quote " stays',
}
`,
    )
  })

  it('a-const-renders-its-type-reference', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'const',
          name: 'bindings',
          exported: true,
          type: { name: 'Record', arguments: [{ name: 'string' }, { name: 'Binding' }] },
          value: { kind: 'data', value: {} },
        },
        { kind: 'const', name: 'limit', type: { name: 'Limit' }, value: { kind: 'data', value: 10 } },
      ],
    })

    expect(source).toBe(`export const bindings: Record<string, Binding> = {}

const limit: Limit = 10
`)
  })

  it('an-exported-function-renders-its-signature-and-body', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'function',
          name: 'run',
          exported: true,
          async: true,
          parameters: [
            { name: 'argv', type: { name: 'ReadonlyArray', arguments: [{ name: 'string' }] } },
            { name: 'options', type: { name: 'Options' } },
          ],
          returnType: { name: 'Promise', arguments: [{ name: 'void' }] },
          body: [{ kind: 'expression', expression: call(identifier('start'), identifier('argv'), identifier('options')) }],
        },
        {
          kind: 'function',
          name: 'identity',
          exported: true,
          parameters: [{ name: 'value', type: { name: 'string' } }],
          returnType: { name: 'string' },
          body: [{ kind: 'return', value: identifier('value') }],
        },
        { kind: 'function', name: 'noop', parameters: [], body: [] },
      ],
    })

    expect(source).toBe(
      `export async function run(argv: ReadonlyArray<string>, options: Options): Promise<void> {
  start(argv, options)
}

export function identity(value: string): string {
  return value
}

function noop() {}
`,
    )
  })

  it('call-member-await-arrow-and-return-render', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'function',
          name: 'main',
          exported: true,
          async: true,
          parameters: [],
          body: [
            {
              kind: 'const',
              name: 'program',
              value: call(member(identifier('commander'), 'createCommand'), { kind: 'data', value: 'clibind' }),
            },
            {
              kind: 'expression',
              expression: call(identifier('register'), { kind: 'data', value: { name: 'run' } }),
            },
            {
              kind: 'const',
              name: 'double',
              value: {
                kind: 'arrow',
                parameters: [{ name: 'value', type: { name: 'number' } }],
                body: call(member(identifier('Math'), 'round'), identifier('value')),
              },
            },
            {
              kind: 'const',
              name: 'load',
              value: {
                kind: 'arrow',
                async: true,
                parameters: [],
                returnType: { name: 'Promise', arguments: [{ name: 'Config' }] },
                body: [
                  {
                    kind: 'return',
                    value: {
                      kind: 'await',
                      expression: call(identifier('read'), {
                        kind: 'arrow',
                        parameters: [],
                        body: { kind: 'data', value: {} },
                      }),
                    },
                  },
                ],
              },
            },
            { kind: 'expression', expression: { kind: 'await', expression: call(member(identifier('program'), 'parseAsync')) } },
            { kind: 'return' },
          ],
        },
      ],
    })

    expect(source).toBe(
      `export async function main() {
  const program = commander.createCommand('clibind')
  register({
    name: 'run',
  })
  const double = (value: number) => Math.round(value)
  const load = async (): Promise<Config> => {
    return await read(() => ({}))
  }
  await program.parseAsync()
  return
}
`,
    )
  })

  it('a-header-comment-renders-first', () => {
    const source = renderModule({
      header: 'Generated by clibind.\nDo not edit.',
      imports: [[{ default: { kind: 'none' }, attributes: [], from: 'commander', names: [{ name: 'Command' }] }]],
      declarations: [{ kind: 'const', name: 'name', exported: true, value: { kind: 'data', value: 'clibind' } }],
    })

    expect(source).toBe(
      `// Generated by clibind.
// Do not edit.

import { Command } from 'commander'

export const name = 'clibind'
`,
    )
  })

  it('renders a class that extends a type, with readonly members whose initialisers reference this', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'class',
          name: 'InvoicePage',
          exported: true,
          extends: call(identifier('definePage'), {
            kind: 'record',
            layout: 'multi-line',
            entries: [{ key: 'url', value: data('/invoices') }],
          }),
          members: [
            { name: 'total', readonly: true, value: call(member(member({ kind: 'this' }, 'define'), 'text'), data('#total')) },
            { name: 'count', readonly: false, value: data(0) },
          ],
        },
        { kind: 'class', name: 'Plain', exported: false, extends: null, members: [] },
      ],
    })

    expect(source).toBe(
      `export class InvoicePage extends definePage({
  url: '/invoices',
}) {
  readonly total = this.define.text('#total')
  count = 0
}

class Plain {}
`,
    )
  })

  it('renders a regexp literal from its pattern and flags', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        { kind: 'const', name: 'total', exported: true, value: { kind: 'regexp', pattern: String.raw`Total: \d+`, flags: 'iu' } },
        { kind: 'const', name: 'plain', value: { kind: 'regexp', pattern: 'a.b', flags: '' } },
      ],
    })

    expect(source).toBe(`export const total = /Total: \\d+/iu

const plain = /a.b/
`)
  })

  it('renders an identifier reference inside a record and inside an array', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'const',
          name: 'site',
          exported: true,
          value: call(identifier('defineSite'), {
            kind: 'record',
            layout: 'inline',
            entries: [
              {
                key: 'pages',
                value: { kind: 'array', layout: 'inline', elements: [identifier('InvoiceListPage'), identifier('AdminPage')] },
              },
              { key: 'home', value: identifier('AdminPage') },
            ],
          }),
        },
      ],
    })

    expect(source).toBe(`export const site = defineSite({ pages: [InvoiceListPage, AdminPage], home: AdminPage })
`)
  })

  it('renders a top-level expression statement in module order', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        { kind: 'const', name: 'first', value: data(1) },
        {
          kind: 'expression',
          expression: call(identifier('describe'), data('identity'), { kind: 'arrow', parameters: [], body: [] }),
        },
        { kind: 'const', name: 'last', value: data(2) },
      ],
    })

    expect(source).toBe(`const first = 1

describe('identity', () => {})

const last = 2
`)
  })

  it('renders import groups with one blank line between groups', () => {
    const source = renderModule({
      imports: [
        [{ default: { kind: 'none' }, attributes: [], from: '@ai-swfactory/pome-runtime', names: [{ name: 'definePage' }] }],
        [],
        [
          { default: { kind: 'none' }, attributes: [], from: './InvoicePage', names: [{ name: 'InvoicePage' }] },
          { default: { kind: 'none' }, attributes: [], from: './site', names: [{ name: 'site' }] },
        ],
      ],
      declarations: [{ kind: 'const', name: 'pages', exported: true, value: identifier('site') }],
    })

    expect(source).toBe(
      `import { definePage } from '@ai-swfactory/pome-runtime'

import { InvoicePage } from './InvoicePage'
import { site } from './site'

export const pages = site
`,
    )
  })

  it('renders inline objects and arrays on one line with no trailing comma, and multi-line ones one entry per line', () => {
    const source = renderModule({
      imports: [],
      declarations: [
        {
          kind: 'const',
          name: 'inline',
          exported: true,
          value: {
            kind: 'record',
            layout: 'inline',
            entries: [
              { key: 'selector', value: data('a') },
              { key: 'tags', value: { kind: 'array', layout: 'inline', elements: [data('x'), data('y')] } },
              { key: 'empty', value: { kind: 'record', layout: 'inline', entries: [] } },
              { key: 'none', value: { kind: 'array', layout: 'inline', elements: [] } },
            ],
          },
        },
        {
          kind: 'const',
          name: 'spread',
          exported: true,
          value: {
            kind: 'record',
            layout: 'multi-line',
            entries: [
              { key: 'name', value: data('run') },
              { key: 'list', value: { kind: 'array', layout: 'multi-line', elements: [data('one'), identifier('two')] } },
            ],
          },
        },
      ],
    })

    expect(source).toBe(
      `export const inline = { selector: 'a', tags: ['x', 'y'], empty: {}, none: [] }

export const spread = {
  name: 'run',
  list: [
    'one',
    two,
  ],
}
`,
    )
  })
})
