import type { Result } from '@ai-swfactory-oss/fp'

import { jsonDocument, type NotJson } from './json'

export interface OpenCliMetadata {
  readonly name: string
  readonly value: string | number | boolean
}

export interface OpenCliArgument {
  readonly name: string
  readonly description: string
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
  readonly description: string
  readonly required: boolean
  readonly arguments: readonly OpenCliOptionValue[]
  readonly metadata: readonly OpenCliMetadata[]
}

export interface OpenCliCommand {
  readonly name: string
  readonly description: string
  readonly options: readonly OpenCliOption[]
  readonly arguments: readonly OpenCliArgument[]
  readonly commands: readonly OpenCliCommand[]
}

export interface OpenCliExitCode {
  readonly code: number
  readonly description: string
}

export interface OpenCliSetting {
  readonly name: string
  readonly value: OpenCliArgument
}

export interface OpenCliRootCommand extends OpenCliCommand {
  readonly exitCodes: readonly OpenCliExitCode[]
  readonly metadata: readonly OpenCliSetting[]
}

export interface OpenCliTemplate {
  readonly opencli: string
  readonly info: { readonly title: string }
  readonly command: OpenCliRootCommand
}

export const openCliText = (template: OpenCliTemplate, version: string): Result<string, NotJson> =>
  jsonDocument({ opencli: template.opencli, info: { title: template.info.title, version }, command: template.command })
