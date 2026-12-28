import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), '..')
const RUNTIME = join(PACKAGE, '..', 'clibind-runtime')
const OUTPUT = join(PACKAGE, 'tests', 'generated', 'runtime-types.json')
const DEPENDENCIES = ['files', 'fp', 'process', 'terminal'].map(name => `@ai-swfactory-oss/${name}`)

const isSource = path => path.startsWith('src/') && path.endsWith('.ts') && !path.endsWith('.spec.ts')

const isDeclaration = path => path.startsWith('dist/') && path.endsWith('.d.ts')

const manifestOf = directory => {
  const { name, type, exports } = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'))
  return JSON.stringify({ name, type, exports })
}

const recorded = (directory, prefix, selects) => [
  [`${prefix}package.json`, manifestOf(directory)],
  ...readdirSync(directory, { recursive: true })
    .filter(path => !path.startsWith('node_modules') && selects(path))
    .sort()
    .map(path => [`${prefix}${path}`, readFileSync(join(directory, path), 'utf8')]),
]

const files = Object.fromEntries([
  ...recorded(RUNTIME, '', isSource),
  ...DEPENDENCIES.flatMap(name => recorded(join(RUNTIME, 'node_modules', name), `node_modules/${name}/`, isDeclaration)),
])

mkdirSync(dirname(OUTPUT), { recursive: true })
writeFileSync(OUTPUT, `${JSON.stringify({ files }, null, 2)}\n`)
