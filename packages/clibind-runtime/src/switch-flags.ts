export type Negation = { readonly kind: 'none' } | { readonly kind: 'flag'; readonly flag: string }

export interface Flagged {
  readonly flag: string
  readonly aliases: readonly string[]
}

export interface Switch extends Flagged {
  readonly default: boolean
  readonly negation: Negation
}

export const flagsOf = ({ flag, aliases }: Flagged): readonly string[] => [flag, ...aliases]

export const switchFlagsOf = (input: Switch): readonly string[] =>
  input.negation.kind === 'flag' ? [...flagsOf(input), input.negation.flag] : flagsOf(input)
