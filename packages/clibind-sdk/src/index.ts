import type { Tree } from '@ai-swfactory-oss/files'

import { compile, type CompileCall } from './compile'
import type { CompileResult } from './diagnostic'

export type { CompileCall } from './compile'
export type { CompileDiagnostic, CompileResult, GeneratedOutput, Refused } from './diagnostic'
export type { ExitRow, FailureCategory, Outcome } from './exits'
export { EXIT_TABLE, FAILURE_CATEGORIES } from './exits'
export type {
  CliMapping,
  CommandMapping,
  ConstantMapping,
  GlobalMapping,
  InputMapping,
  MappingIssue,
  MappingRead,
  OptionMapping,
  OutputForm,
  PositionalMapping,
  ScalarType,
  SwitchMapping,
} from './mapping'
export { mappingJsonSchema, parseMapping } from './mapping'
export type {
  CliOutput,
  ExitCodeResult,
  JsonResult,
  LinesResult,
  OperationResult,
  OutputFailed,
  OutputRead,
  Parser,
  PorcelainChanged,
  PorcelainEntry,
  PorcelainHeader,
  PorcelainPath,
  PorcelainRenamed,
  PorcelainResult,
} from './output'
export { readOutput } from './output'

export interface Clibind {
  readonly compile: (tree: Tree, call: CompileCall) => CompileResult
}

export const createClibind = (): Clibind => ({ compile })
