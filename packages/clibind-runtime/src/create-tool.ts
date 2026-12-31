import { err, fromThrowing, ok, type Result } from '@ai-swfactory-oss/fp'
import type { Ending, Execution, Invocation, Process, Streams } from '@ai-swfactory-oss/process'

import type { DataObject } from './json-tree'
import { type OperationResult, readOutput } from './output'
import { type InvalidTool, readTool } from './read-tool'
import type { Tool } from './tool'
import { toolArgsOf, type ToolInput } from './tool-args'
import type { ToolData, ToolOperationData } from './tool-data'
import type { OwnToolFailure, ToolFailure, UnnamedExit, UnreadableOutput } from './tool-failure'

export type ToolProgram = Omit<Invocation, 'args' | 'stdin'>

export interface ToolPorts {
  readonly process: Process
}

export interface ToolOptions extends ToolProgram {
  readonly ports: ToolPorts
}

type RunOperation = (...input: readonly ToolInput[]) => Promise<Result<OperationResult['value'], ToolFailure<string>>>

type Operations = Readonly<Record<string, RunOperation>>

interface Finished {
  readonly ending: Ending
  readonly streams: Streams
}

interface NotText {
  readonly kind: 'not-text'
}

const EXIT_FALSE = 1

const NO_INPUT: ToolInput = {}

const finishedOf = (name: string, execution: Execution): Result<Finished, OwnToolFailure> => {
  switch (execution.kind) {
    case 'exited':
    case 'timed-out':
    case 'signalled':
      return ok({ ending: execution, streams: execution })
    case 'unread-changes':
      return ok({ ending: execution.ending, streams: execution })
    case 'not-started':
      return err({ kind: 'not-started', message: `${name} did not start: ${execution.message}` })
    case 'unknown-invocation':
      return err({ kind: 'run-failed', message: `${name} was not run: the process port does not know this invocation` })
    case 'repeated-input-path':
      return err({ kind: 'run-failed', message: `${name} was not run: the input has the path ${execution.path} twice` })
    case 'container-not-removed':
      return err({ kind: 'run-failed', message: `${name} left the container ${execution.container} behind` })
  }
}

const exitCodeOf = (name: string, ending: Ending): Result<number, OwnToolFailure> => {
  switch (ending.kind) {
    case 'exited':
      return ok(ending.exitCode)
    case 'timed-out':
      return err({ kind: 'timed-out', message: `${name} did not end within its time limit` })
    case 'signalled':
      return err({ kind: 'signalled', message: `${name} was ended by the signal ${ending.signal}` })
  }
}

const messageOf = (name: string, exitCode: number, stderr: Uint8Array): string => {
  const text = new TextDecoder().decode(stderr).trim()
  return text === '' ? `${name} exited with code ${String(exitCode)}` : text
}

const textOf = (name: string, stdout: Uint8Array): Result<string, UnreadableOutput> => {
  const text = fromThrowing(
    () => new TextDecoder('utf-8', { fatal: true }).decode(stdout),
    (): NotText => ({ kind: 'not-text' }),
  )
  return text.ok ? text : err({ kind: 'unreadable-output', message: `the output of ${name} is not UTF-8 text` })
}

const isAnswer = ({ output }: ToolOperationData, exitCode: number): boolean =>
  exitCode === 0 || (output === 'exit-code' && exitCode === EXIT_FALSE)

const unnamed = (name: string, exitCode: number, stderr: Uint8Array): Result<never, UnnamedExit> =>
  err({ kind: 'failed', message: messageOf(name, exitCode, stderr), exitCode })

const resultOf = (
  name: string,
  operation: ToolOperationData,
  execution: Execution,
): Result<OperationResult['value'], ToolFailure<string>> => {
  const finished = finishedOf(name, execution)
  if (!finished.ok) return finished
  const { ending, streams } = finished.value
  const exited = exitCodeOf(name, ending)
  if (!exited.ok) return exited
  const exitCode = exited.value
  for (const [exit, code] of Object.entries(operation.exits)) {
    if (code === exitCode) return err({ kind: 'named-exit', name: exit, message: messageOf(name, exitCode, streams.stderr), exitCode })
  }
  if (!isAnswer(operation, exitCode)) return unnamed(name, exitCode, streams.stderr)
  const stdout = textOf(name, streams.stdout)
  if (!stdout.ok) return stdout
  const read = readOutput(operation.output, { stdout: stdout.value, exitCode })
  return read.success ? ok(read.result.value) : err({ kind: 'unreadable-output', message: `${name}: ${read.message}` })
}

const operationsOf = (tool: ToolData, { ports, ...program }: ToolOptions): Operations =>
  Object.fromEntries(
    tool.operations.map((operation): readonly [string, RunOperation] => [
      operation.name,
      async (...given) => {
        const args = toolArgsOf(operation, given[0] ?? NO_INPUT)
        if (!args.ok) return args
        const execution = await ports.process.execute({ ...program, args: args.value, stdin: new Uint8Array() })
        return resultOf(`${tool.name} ${operation.name}`, operation, execution)
      },
    ]),
  )

const isTool = <D extends DataObject>(tool: ToolData, operations: Operations): operations is Operations & Tool<D> =>
  tool.operations.every(({ name }) => Object.hasOwn(operations, name))

export const createTool = <const D extends DataObject>(data: D, options: ToolOptions): Result<Tool<D>, InvalidTool> => {
  const read = readTool(data)
  if (!read.ok) return read
  const operations = operationsOf(read.value, options)
  return isTool<D>(read.value, operations)
    ? ok(operations)
    : err({ kind: 'invalid-tool', issues: [], message: 'the tool file does not give every operation' })
}
