export interface OpenCliArgument {
  readonly name: string
  readonly description: string
  readonly required: boolean
}

export interface OpenCliOptionValue {
  readonly name: string
  readonly required: boolean
}

export interface OpenCliOption {
  readonly name: string
  readonly description: string
  readonly required: boolean
  readonly arguments: readonly OpenCliOptionValue[]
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

export interface OpenCliRootCommand extends OpenCliCommand {
  readonly exitCodes: readonly OpenCliExitCode[]
}

export interface OpenCliTemplate {
  readonly opencli: string
  readonly info: { readonly title: string }
  readonly command: OpenCliRootCommand
}

export const openCliText = (template: OpenCliTemplate, version: string): string =>
  `${JSON.stringify({ opencli: template.opencli, info: { title: template.info.title, version }, command: template.command }, null, 2)}\n`
