import { Color } from 'three'
import { describe, expect, it } from 'vitest'
import { appendProblemOutlineBand } from './unsupportedOutlineGeometry'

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
