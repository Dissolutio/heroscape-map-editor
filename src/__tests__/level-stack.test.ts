import { describe, expect, it } from 'vitest'
import {
  getLevelBarWidth,
  getLevelBars,
  getLevelStack,
} from '../controls/levelStack'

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

describe('level bar widths', () => {
  it('runs from 40% of a full bar to a full bar, by square root', () => {
    const full = getLevelBarWidth(16, 16)
    expect(full).toBeLessThan(1)
    expect(getLevelBarWidth(0, 16)).toBeCloseTo(full * 0.4)
    expect(getLevelBarWidth(4, 16)).toBeCloseTo(full * 0.7)
    expect(getLevelBarWidth(0, 0)).toBeCloseTo(full * 0.4)
  })
  it('makes only the empty level above the top widest', () => {
    const bars = getLevelBars([0, 1, 2, 3], [2, 2], 2)
    expect(bars.map((bar) => bar.count)).toEqual([0, 0, 2, 0])
    expect(bars.map((bar) => bar.isAboveMap)).toEqual([
      false,
      false,
      false,
      true,
    ])
    expect(bars[3].width).toBe(1)
    expect(Math.max(...bars.slice(0, 3).map((bar) => bar.width))).toBeLessThan(
      1,
    )
  })
  it('turns into an ordinary bar once a piece is there', () => {
    const [, bar] = getLevelBars([0, 1], [1], 0)
    expect(bar.isAboveMap).toBe(false)
    expect(bar.width).toBeLessThan(1)
  })
  it('counts left out levels toward the nearest level on the map', () => {
    const bars = getLevelBars([0, 4, 8, 9], [1, 3, 5, 8.75], 8)
    expect(bars.map((bar) => bar.count)).toEqual([1, 2, 1, 0])
  })
})
