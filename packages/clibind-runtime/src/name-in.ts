const tailOf = (segments: readonly string[]): string => segments.slice(-1).join('')

const capitalised = (name: string): string => `${name.slice(0, 1).toUpperCase()}${name.slice(1)}`

const joinedName = (field: readonly string[]): string =>
  field.map((segment, index) => (index === 0 ? segment : capitalised(segment))).join('')

export const nameIn = (all: readonly { readonly field: readonly string[] }[], field: readonly string[]): string => {
  const last = tailOf(field)
  return all.filter(other => tailOf(other.field) === last).length > 1 ? joinedName(field) : last
}
