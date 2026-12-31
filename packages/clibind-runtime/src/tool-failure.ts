export interface NamedExit<K extends string> {
  readonly kind: 'named-exit'
  readonly name: K
  readonly message: string
  readonly exitCode: number
}

export interface UnnamedExit {
  readonly kind: 'failed'
  readonly message: string
  readonly exitCode: number
}

export interface UnreadableOutput {
  readonly kind: 'unreadable-output'
  readonly message: string
}

export interface InvalidInput {
  readonly kind: 'invalid-input'
  readonly message: string
}

export interface ToolNotStarted {
  readonly kind: 'not-started'
  readonly message: string
}

export interface ToolTimedOut {
  readonly kind: 'timed-out'
  readonly message: string
}

export interface ToolSignalled {
  readonly kind: 'signalled'
  readonly message: string
}

export interface ToolRunFailed {
  readonly kind: 'run-failed'
  readonly message: string
}

export type OwnToolFailure = UnnamedExit | UnreadableOutput | InvalidInput | ToolNotStarted | ToolTimedOut | ToolSignalled | ToolRunFailed

export type ToolFailure<K extends string> = NamedExit<K> | OwnToolFailure
