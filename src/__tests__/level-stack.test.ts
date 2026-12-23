import { describe, expect, it } from 'vitest'
import { getLevelStack } from '../controls/levelStack'

describe('level stack', () => {
  it('retains all levels on short maps including half levels', () => {
    expect(getLevelStack([0, 0.5, 1, 2])).toEqual([0, 0.5, 1, 2])
  })
  it('bounds tall maps and preserves both ends in order', () => {
    const stack = getLevelStack(Array.from({ length: 100 }, (_, i) => i))
    expect(stack).toHaveLength(12)
    expect(stack[0]).toBe(0)
    expect(stack[stack.length - 1]).toBe(99)
    expect(stack.every((value, i) => i === 0 || value > stack[i - 1])).toBe(
      true,
    )
  })
})
