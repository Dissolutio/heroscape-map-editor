import { Color } from 'three'
import { describe, expect, it } from 'vitest'
import {
  appendProblemOutlineBand,
  getOutlineMiters,
} from './unsupportedOutlineGeometry'

describe('unsupported outline bands', () => {
  it('builds a real-width, outward-facing triangle strip with vertex opacity', () => {
    const positions: number[] = []
    const colors: number[] = []

    appendProblemOutlineBand(
      positions,
      colors,
      {
        start: { x: 0, y: 1, z: 0 },
        end: { x: 1, y: 1, z: 0 },
      },
      new Color('#ffe000'),
      0.45,
      0.07,
      0.22,
    )

    expect(positions).toHaveLength(18)
    expect(positions.slice(0, 3)).toEqual([0, 1.012, -0.07])
    expect(positions[6]).toBe(1)
    expect(positions[7]).toBe(1.012)
    expect(positions[8]).toBeCloseTo(-0.29)
    expect(colors).toHaveLength(24)
    expect(colors.filter((_, index) => index % 4 === 3)).toEqual([
      0.45, 0.45, 0.45, 0.45, 0.45, 0.45,
    ])
  })

  it('ignores degenerate edges', () => {
    const positions: number[] = []
    const colors: number[] = []

    appendProblemOutlineBand(
      positions,
      colors,
      {
        start: { x: 1, y: 1, z: 1 },
        end: { x: 1, y: 1, z: 1 },
      },
      new Color('#ffe000'),
      1,
      0.02,
      0.22,
    )

    expect(positions).toEqual([])
    expect(colors).toEqual([])
  })
})

describe('getOutlineMiters', () => {
  const at = (x: number, z: number) => ({ x, y: 0, z })
  // An L: five outside corners and one inside corner.
  const corners = [at(0, 0), at(0, 2), at(1, 2), at(1, 1), at(2, 1), at(2, 0)]
  const edges = corners.map((start, index) => ({
    start,
    end: corners[(index + 1) % corners.length],
  }))

  it('gives both edges of a corner the same joint', () => {
    const miters = getOutlineMiters(edges)
    for (const [index, miter] of miters.entries()) {
      const next = miters[(index + 1) % miters.length]
      expect(miter.end.x).toBeCloseTo(next.start.x)
      expect(miter.end.z).toBeCloseTo(next.start.z)
      expect(Math.hypot(miter.end.x, miter.end.z)).toBeCloseTo(Math.SQRT2)
    }
  })

  it('keeps an end without a neighbor square', () => {
    const [miter] = getOutlineMiters([edges[0]])
    expect(Math.hypot(miter.start.x, miter.start.z)).toBeCloseTo(1)
    expect(miter.end).toEqual(miter.start)
  })
})
