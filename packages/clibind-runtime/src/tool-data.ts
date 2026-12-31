import type { InputData } from './cli-data'
import type { Parser } from './output'

export interface ToolOperationData {
  readonly name: string
  readonly description: string
  readonly args: readonly string[]
  readonly input: readonly InputData[]
  readonly output: Parser
  readonly exits: Readonly<Record<string, number>>
}

export interface ToolData {
  readonly name: string
  readonly operations: readonly ToolOperationData[]
}
