export type Negation = { readonly kind: 'none' } | { readonly kind: 'flag'; readonly flag: string }

export interface Switch {
  readonly flag: string
  readonly default: boolean
  readonly negation: Negation
}

export const switchFlagsOf = ({ flag, negation }: Switch): readonly string[] => (negation.kind === 'flag' ? [flag, negation.flag] : [flag])
