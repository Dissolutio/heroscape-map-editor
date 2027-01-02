import { describe, expect, it } from 'vitest'
import { getLevelBars, getLevelStack } from '../controls/levelStack'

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
  it('has bars only for levels with pieces, and marks the empty ones', () => {
    expect(getLevelBars(new Set([10, 1, 2, 2.5, 3, 20]))).toEqual([
      { level: 1, gap: false },
      { level: 2, gap: false },
      { level: 2.5, gap: false },
      { level: 3, gap: false },
      { level: 10, gap: true },
      { level: 20, gap: true },
    ])
    expect(getLevelBars([0])).toEqual([])
  })
})
