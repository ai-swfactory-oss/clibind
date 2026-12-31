import type { z } from 'zod'

export interface Read<T> {
  readonly items: readonly T[]
  readonly issues: readonly string[]
}

const placeOf = (path: readonly PropertyKey[]): string => (path.length === 0 ? 'the file' : path.map(String).join('.'))

export const zodIssues = (path: readonly string[], error: z.ZodError): readonly string[] =>
  error.issues.map(issue => `${placeOf([...path, ...issue.path])}: ${issue.message}`)

export const joined = <T>(reads: readonly Read<T>[]): Read<T> => ({
  items: reads.flatMap(read => read.items),
  issues: reads.flatMap(read => read.issues),
})

export const checked = (path: readonly string[], problems: readonly (readonly [boolean, string])[]): readonly string[] =>
  problems.filter(([wrong]) => wrong).map(([, message]) => `${placeOf(path)}: ${message}`)
