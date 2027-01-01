import { type DataObject, type DataValue, isObject } from './json-tree'

const SHARED_NAMES: readonly string[] = ['string', 'number', 'choice', 'strings', 'numbers', 'choices', 'switch']

const OWN_NAMES: readonly string[] = [
  'optional-string',
  'optional-number',
  'optional-choice',
  'constant',
  'constant-word',
  'stdin-text',
  'stdin-json',
]

const holdsOnlyObjects = (value: DataValue): boolean => isObject(value) && Object.values(value).every(isObject)

export const isField = (value: DataObject): boolean => {
  const entries = Object.entries(value)
  return (
    entries.length === 1 &&
    entries.every(([name, inner]) => OWN_NAMES.includes(name) || (SHARED_NAMES.includes(name) && !holdsOnlyObjects(inner)))
  )
}
