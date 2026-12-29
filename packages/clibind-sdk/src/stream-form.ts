import type { OutputForm } from './mapping'

export const isStreamForm = (form: OutputForm): boolean => form === 'line-stream' || form === 'json-stream'
