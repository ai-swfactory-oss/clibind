import type { Result } from '@ai-swfactory-oss/fp'

import { jsonDocument, type NotJson } from './json'

export interface OpenCliMetadata {
  readonly name: string
  readonly value: string | number | boolean
}

export interface OpenCliArgument {
  readonly name: string
  readonly description: string
  readonly hidden: boolean
  readonly required: boolean
  readonly acceptedValues: readonly string[]
  readonly metadata: readonly OpenCliMetadata[]
}

export interface OpenCliOptionValue {
  readonly name: string
  readonly required: boolean
  readonly acceptedValues: readonly string[]
}

export interface OpenCliOption {
  readonly name: string
  readonly aliases: readonly string[]
  readonly description: string
  readonly hidden: boolean
  readonly required: boolean
  readonly arguments: readonly OpenCliOptionValue[]
  readonly metadata: readonly OpenCliMetadata[]
}

export interface OpenCliExitCode {
  readonly code: number
  readonly description: string
}

export interface OpenCliCommand {
  readonly name: string
  readonly description: string
  readonly hidden: boolean
  readonly options: readonly OpenCliOption[]
  readonly arguments: readonly OpenCliArgument[]
  readonly commands: readonly OpenCliCommand[]
  readonly exitCodes: readonly OpenCliExitCode[]
}

export interface OpenCliSetting {
  readonly name: 'environment'
  readonly value: OpenCliArgument
}

export interface OpenCliRootExits {
  readonly name: 'root-command'
  readonly value: readonly OpenCliExitCode[]
}

export interface OpenCliRootCommand extends OpenCliCommand {
  readonly metadata: readonly (OpenCliSetting | OpenCliRootExits)[]
}

export interface OpenCliTemplate {
  readonly opencli: string
  readonly info: { readonly title: string }
  readonly command: OpenCliRootCommand
}

export const openCliText = (template: OpenCliTemplate, version: string): Result<string, NotJson> =>
  jsonDocument({ opencli: template.opencli, info: { title: template.info.title, version }, command: template.command })
