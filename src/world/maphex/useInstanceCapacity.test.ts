import { describe, expect, it } from 'vitest'
import { INSTANCE_LIMIT } from '../../utils/constants'
import { growInstanceCapacity } from './useInstanceCapacity'

describe('growInstanceCapacity', () => {
  it('starts small and always has room for every instance', () => {
    expect(growInstanceCapacity(0, 0)).toBe(1024)
    expect(growInstanceCapacity(0, 1024)).toBe(1024)
    expect(growInstanceCapacity(1024, 1025)).toBe(2048)
    expect(growInstanceCapacity(0, 5000)).toBe(8192)
  })

  it('never shrinks, so hiding a turning piece does not rebuild the mesh', () => {
    expect(growInstanceCapacity(2048, 1023)).toBe(2048)
  })

  it('stops at the instance limit', () => {
    expect(growInstanceCapacity(0, INSTANCE_LIMIT * 2)).toBe(INSTANCE_LIMIT)
  })
})
