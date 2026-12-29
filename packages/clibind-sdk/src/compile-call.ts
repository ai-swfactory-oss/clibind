import { err, ok, type Result } from '@ai-swfactory-oss/fp'
import { z } from 'zod'

import type { CompileCall } from './compile'
import { type MappingIssue, mappingSchema } from './mapping'

export interface InvalidCall {
  readonly kind: 'invalid-call'
  readonly issues: readonly MappingIssue[]
}

const PATH = /^(?:[^/\\]+(?:\/[^/\\]+)*)?$/

const compileCallSchema = z.strictObject({
  directory: z.string().regex(PATH),
  output: z.string().regex(PATH),
  mapping: mappingSchema,
})

export const parseCompileCall = (data: unknown): Result<CompileCall, InvalidCall> => {
  const read = compileCallSchema.safeParse(data)
  if (read.success) return ok(read.data)
  return err({
    kind: 'invalid-call',
    issues: read.error.issues.map(issue => ({ path: issue.path.map(String), message: issue.message })),
  })
}
