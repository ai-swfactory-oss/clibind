import type { InputType, ListPresence } from './typed-value'

export interface PathOrStdinType {
  readonly kind: 'path-or-stdin'
}

export interface PathOrStdinInput {
  readonly type: PathOrStdinType
  readonly presence: ListPresence
}

export type StdinFormat = 'text' | 'json'

export interface StdinInput {
  readonly kind: 'stdin'
  readonly format: StdinFormat
}

export type PathOrContent = { readonly kind: 'path'; readonly path: string } | { readonly kind: 'content'; readonly text: string }

interface Worded {
  readonly type: InputType | PathOrStdinType
}

export const takesDash = <T extends Worded>(input: T): input is Extract<T, PathOrStdinInput> =>
  typeof input.type !== 'string' && input.type.kind === 'path-or-stdin'
