export type { CompileDiagnostic } from './diagnostic'
export type { ExitRow, FailureCategory, Outcome } from './exits'
export { EXIT_TABLE, FAILURE_CATEGORIES } from './exits'
export type {
  ChoiceMapping,
  CliMapping,
  CommandMapping,
  ConstantMapping,
  EnvironmentMapping,
  GlobalMapping,
  GlobalOptionMapping,
  GlobalSwitchMapping,
  InputMapping,
  InvalidMapping,
  MappingIssue,
  MappingJsonSchema,
  NegationMapping,
  OptionMapping,
  OutputForm,
  PositionalMapping,
  PresenceMapping,
  ReportMapping,
  ScalarType,
  SdkMapping,
  SwitchMapping,
  TypeMapping,
} from './mapping'
export { mappingJsonSchema, parseMapping } from './mapping'
export {
  type Clibind,
  type ClibindConfig,
  type ClibindOptions,
  type ClibindPorts,
  type CompileFailure,
  type CompileRequest,
  createClibind,
  type RefusedCompile,
  type RefusedMapping,
  type UnreadableMapping,
} from './mapping-compiler'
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
