export { mappingIssues } from './check-mapping'
export type { ExitRow, FailureCategory, Outcome } from './exits'
export { EXIT_TABLE, FAILURE_CATEGORIES } from './exits'
export type { DataValue } from './json'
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
export { openCliOf } from './opencli'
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
