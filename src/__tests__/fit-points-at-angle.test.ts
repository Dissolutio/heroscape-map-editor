import { describe, expect, it } from 'vitest'
import { getPerspectiveFit } from '../utils/fitPointsAtAngle'

const points = [
  { across: -10, up: -2, away: 0 },
  { across: 12, up: 1, away: 8 },
  { across: 3, up: 6, away: -4 },
]
const see = (
  fit: ReturnType<typeof getPerspectiveFit>,
  tanAcross: number,
  tanUp: number,
) =>
  points.map(({ across, up, away }) => ({
    x: (across - fit.across) / ((away + fit.distance) * tanAcross),
    y: (up - fit.up) / ((away + fit.distance) * tanUp),
  }))

describe('fitting points at the camera angle', () => {
  it('keeps every point in the free area and touches two of its sides', () => {
    for (const [tanAcross, tanUp] of [
      [0.6, 0.3],
      [0.25, 0.5],
    ]) {
      const area = { left: -0.9, right: 0.6, bottom: -0.5, top: 0.95 }
      const seen = see(
        getPerspectiveFit(points, area, tanAcross, tanUp),
        tanAcross,
        tanUp,
      )
      const xs = seen.map(({ x }) => x)
      const ys = seen.map(({ y }) => y)
      const gaps = [
        Math.min(...xs) - area.left,
        area.right - Math.max(...xs),
        Math.min(...ys) - area.bottom,
        area.top - Math.max(...ys),
      ]
      expect(Math.min(...gaps)).toBeGreaterThan(-1e-9)
      expect(gaps.filter((gap) => gap < 1e-9)).toHaveLength(2)
    }
  })
})
