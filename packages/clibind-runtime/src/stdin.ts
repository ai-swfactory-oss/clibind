import { ok, type Result } from '@ai-swfactory-oss/fp'

import { jsonIn, type JsonValue, type NotJson } from './json'
import { given, type GivenOrAbsent } from './presence'
import type { PathOrContent, StdinFormat } from './stdin-input'
import type { TypedList, TypedValue } from './typed-value'

export type StdinValueOf<F extends StdinFormat> = F extends 'json' ? JsonValue : string

export type ReadStdin = () => Promise<string>

type WordValue = TypedValue | TypedList | boolean

export type ContentValue = PathOrContent | GivenOrAbsent<PathOrContent> | readonly PathOrContent[]

const DASH = '-'

const BYTE_ORDER_MARK = /^\uFEFF/

const isList = (value: WordValue): value is TypedList => Array.isArray(value)

const contentOf = (word: string | number | boolean, stdin: string): PathOrContent =>
  word === DASH ? { kind: 'content', text: stdin } : { kind: 'path', path: String(word) }

export const isDash = (word: string): boolean => word === DASH

export const holdsDash = (value: WordValue): boolean => {
  if (isList(value)) return value.includes(DASH)
  return value === DASH || (typeof value === 'object' && value.kind === 'given' && value.value === DASH)
}

export const contentValueOf = (value: WordValue, stdin: string): ContentValue => {
  if (isList(value)) return value.map(word => contentOf(word, stdin))
  if (typeof value !== 'object') return contentOf(value, stdin)
  return value.kind === 'given' ? given(contentOf(value.value, stdin)) : value
}

export const stdinValueOf = (format: StdinFormat, stdin: string): Result<JsonValue, NotJson> =>
  format === 'json' ? jsonIn(stdin.replace(BYTE_ORDER_MARK, '')) : ok(stdin)
