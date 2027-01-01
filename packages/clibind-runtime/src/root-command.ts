import type { OpenCliOption } from './opencli'

export const ROOT_COMMAND = 'root-command'

export const isOfRootCommand = ({ metadata }: OpenCliOption): boolean => metadata.some(({ name }) => name === ROOT_COMMAND)
