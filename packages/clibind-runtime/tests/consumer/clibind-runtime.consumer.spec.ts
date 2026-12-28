import * as published from '@ai-swfactory-oss/clibind-runtime'
import { describe, expect, it } from 'vitest'

describe('the published clibind-runtime entry', () => {
  it('the published clibind-runtime entry exports createClibindRuntime and failureCodeOf and nothing else', () => {
    expect(Object.keys(published).sort()).toEqual(['createClibindRuntime', 'failureCodeOf'])
  })
})
