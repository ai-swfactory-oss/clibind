export type DataValue = string | number | boolean | null | readonly DataValue[] | DataObject

export interface DataObject {
  readonly [name: string]: DataValue
}

export type FileValue = string | number | boolean | null | readonly FileValue[] | FileObject

export interface FileObject {
  readonly [name: string]: FileValue | undefined
}

export interface Leaf {
  readonly path: readonly string[]
  readonly value: DataValue
}

export const isList = (value: DataValue): value is readonly DataValue[] => Array.isArray(value)

export const isObject = (value: DataValue): value is DataObject => typeof value === 'object' && value !== null && !isList(value)

const isBranch = (value: DataValue): value is DataObject => isObject(value) && Object.keys(value).length > 0

export const leavesOf = (tree: DataObject, isLeaf: (value: DataObject) => boolean): readonly Leaf[] =>
  Object.entries(tree).flatMap(([name, value]) =>
    isBranch(value) && !isLeaf(value)
      ? leavesOf(value, isLeaf).map(leaf => ({ path: [name, ...leaf.path], value: leaf.value }))
      : [{ path: [name], value }],
  )
