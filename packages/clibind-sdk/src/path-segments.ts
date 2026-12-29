export const headOf = (segments: readonly string[]): string => segments.slice(0, 1).join('')

export const tailOf = (segments: readonly string[]): string => segments.slice(-1).join('')

export const startsWith = (segments: readonly string[], prefix: readonly string[]): boolean =>
  prefix.every((segment, index) => segments[index] === segment)
