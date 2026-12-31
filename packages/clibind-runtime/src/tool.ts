import type { Result } from '@ai-swfactory-oss/fp'

import type { ArgumentsOf, ExitsOf, InputOf, Keys } from './checked-data'
import type { OperationResult } from './output'
import type { ToolFailure } from './tool-failure'

type ResultOf<C> = C extends { readonly output: infer O } ? Extract<OperationResult, { readonly parser: Keys<O> }>['value'] : never

type OperationOf<C> = (...input: ArgumentsOf<InputOf<C>>) => Promise<Result<ResultOf<C>, ToolFailure<ExitsOf<C>>>>

export type Tool<D> = D extends { readonly operations: infer O } ? { readonly [K in keyof O]: OperationOf<O[K]> } : never
