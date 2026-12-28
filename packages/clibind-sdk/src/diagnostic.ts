export interface CompileDiagnostic {
  readonly path: string
  readonly message: string
}

export interface Refused {
  readonly kind: 'refused'
  readonly diagnostics: readonly CompileDiagnostic[]
}

export interface GeneratedOutput {
  readonly path: string
  readonly bytes: Uint8Array
}

export type CompileResult = { readonly kind: 'compiled'; readonly outputs: readonly GeneratedOutput[] } | Refused

export const refused = (path: string, messages: readonly string[]): Refused => ({
  kind: 'refused',
  diagnostics: messages.map(message => ({ path, message })),
})
