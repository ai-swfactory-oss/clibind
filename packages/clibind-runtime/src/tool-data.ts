import type { InputData } from './cli-data'
import type { Parser } from './output'
import type { PathOrStdinType } from './stdin-input'

export type ToolInputData = Exclude<InputData, { readonly kind: 'stdin' } | { readonly type: PathOrStdinType }>

export interface ToolOperationData {
  readonly name: string
  readonly description: string
  readonly args: readonly string[]
  readonly input: readonly ToolInputData[]
  readonly output: Parser
  readonly exits: Readonly<Record<string, number>>
}

export interface ToolData {
  readonly name: string
  readonly operations: readonly ToolOperationData[]
}
