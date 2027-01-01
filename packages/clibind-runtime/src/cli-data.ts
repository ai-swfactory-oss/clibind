import type { OptionInput, PositionalInput, RepeatedOptionInput, RepeatedPositionalInput, SwitchInput } from './command'
import type { OutputForm, StreamForm } from './ending'
import type { EnvironmentInput, GlobalOptionInput, GlobalSwitchInput } from './globals'
import type { JsonSwitch } from './json-switch'
import type { DataValue } from './json-tree'
import type { GivenOrAbsent } from './presence'
import type { StdinInput } from './stdin-input'

interface Described {
  readonly field: readonly string[]
  readonly description: string
}

interface Hideable {
  readonly hidden: boolean
}

export type InputData = (PositionalInput | RepeatedPositionalInput | OptionInput | RepeatedOptionInput | SwitchInput | StdinInput) &
  Described &
  Hideable

export type GlobalData = (GlobalOptionInput | GlobalSwitchInput | EnvironmentInput) & Described

export interface ConstantData {
  readonly field: readonly string[]
  readonly value: DataValue
}

export interface ResultExitData {
  readonly field: readonly string[]
  readonly value: string
  readonly code: number
  readonly description: string
}

export interface CommandData {
  readonly words: readonly string[]
  readonly operation: readonly string[]
  readonly arguments: readonly string[]
  readonly description: string
  readonly hidden: boolean
  readonly input: readonly InputData[]
  readonly constants: readonly ConstantData[]
  readonly output: OutputForm | StreamForm
  readonly exits: Readonly<Record<string, number>>
  readonly resultExits: readonly ResultExitData[]
  readonly usageExit: number
  readonly defectExit: number
  readonly needsTerminal: boolean
}

export interface CliData {
  readonly name: string
  readonly description: string
  readonly globals: readonly GlobalData[]
  readonly jsonSwitch: GivenOrAbsent<JsonSwitch>
  readonly groups: Readonly<Record<string, string>>
  readonly close: GivenOrAbsent<readonly string[]>
  readonly commands: readonly CommandData[]
}
