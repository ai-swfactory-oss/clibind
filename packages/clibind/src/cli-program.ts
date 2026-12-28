import { type CompileDiagnostic, EXIT_TABLE, type Outcome, parseMapping } from '@ai-swfactory-oss/clibind-sdk'
import { cliGenerator } from '@ai-swfactory-oss/clibind-sdk/generate'
import { escapeGlob, type Files, joinPath } from '@ai-swfactory-oss/files'
import type { Terminal } from '@ai-swfactory-oss/terminal'
import { Command } from 'commander'

export interface CliDependencies {
  readonly files: Files
  readonly terminal: Terminal
}

const SOURCE_DIRECTORY = 'src'

const decoder = new TextDecoder()

const exitCodeOf = (outcome: Outcome): number => {
  const row = EXIT_TABLE.find(candidate => candidate.outcome === outcome)
  if (row === undefined) throw new Error(`the exit table has no row for the outcome '${outcome}'`)
  return row.code
}

const normalised = (path: string): string =>
  path
    .split('/')
    .filter(segment => segment !== '' && segment !== '.')
    .join('/')

const parsedJson = (text: string): unknown => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

const mappingDataAt = async (files: Files, path: string): Promise<unknown> => {
  const snapshot = await files.snapshot({ root: '', include: [escapeGlob(path)], exclude: [] })
  const [entry] = snapshot.kind === 'snapshot' ? snapshot.tree.entries : []
  return entry?.kind === 'file' ? parsedJson(decoder.decode(entry.content)) : undefined
}

const reported = async (terminal: Terminal, diagnostics: readonly CompileDiagnostic[]): Promise<Outcome> => {
  for (const diagnostic of diagnostics) await terminal.write('stderr', `${diagnostic.path}: ${diagnostic.message}\n`)
  return 'failed'
}

const compileCommand = async ({ files, terminal }: CliDependencies, path: string): Promise<Outcome> => {
  const data = await mappingDataAt(files, path)
  if (data === undefined) return reported(terminal, [{ path, message: 'the mapping is missing or is not JSON' }])
  const read = parseMapping(data)
  if (read.kind === 'invalid-mapping')
    return reported(
      terminal,
      read.issues.map(issue => ({ path, message: `${issue.path.join('.')}: ${issue.message}` })),
    )
  const directory = path.split('/').slice(0, -1).join('/')
  const result = await cliGenerator.generate({ directory, output: joinPath(directory, SOURCE_DIRECTORY), mapping: read.mapping }, { files })
  if ('kind' in result) return reported(terminal, result.diagnostics)
  for (const output of result.outputs) await terminal.write('stdout', `${output.path}\n`)
  return 'success'
}

export const runCli = async (dependencies: CliDependencies, argv: readonly string[]): Promise<number> => {
  let outcome: Outcome = 'success'
  await new Command('clibind')
    .description('Compile a CLI from a mapping and the SDK it names.')
    .addCommand(
      new Command('compile')
        .description('Compile the mapping, which sits in the CLI package beside its package.json, and print the path of every output.')
        .argument('<mapping>', 'the mapping, a JSON file')
        .action(async (mapping: string) => {
          outcome = await compileCommand(dependencies, normalised(mapping))
        }),
    )
    .parseAsync([...argv], { from: 'user' })
  return exitCodeOf(outcome)
}
