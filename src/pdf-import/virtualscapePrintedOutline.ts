import type { Panel, Point } from './virtualscapePdfVectors'

type Grid = {
  width: number
  rise: number
  pixel(q: number, row: number): Point
  axial(x: number, y: number): Point
}
function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1]
  const length = dx * dx + dy * dy
  const t = length
    ? Math.max(
        0,
        Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length),
      )
    : 0
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)
}
// Matching both directions tolerates vertices merged by printer rounding,
// while requiring the full traced outline, not just its bounding rectangle.
export function matchPrintedOutline(
  shape: Panel['shapes'][number],
  grid: Grid,
  profiles: [number, Point[]][],
) {
  if (
    shape.curved ||
    shape.points.length < 3 ||
    shape.points.length >
      Math.max(...profiles.map(([, points]) => points.length)) * 2 + 2
  )
    return
  let best: { anchor: Point; rotation: number; score: number } | undefined
  for (const [rotation, profile] of profiles) {
    const tried = new Set<string>()
    for (const p of shape.points) {
      const anchor = grid.axial(
        p[0] - profile[0][0] * grid.width,
        p[1] - profile[0][1] * grid.rise,
      )
      const key = anchor.join(',')
      if (tried.has(key)) continue
      tried.add(key)
      const [x, y] = grid.pixel(...anchor)
      const points = shape.points.map(
        ([u, v]): Point => [(u - x) / grid.width, (v - y) / grid.rise],
      )
      const distances = (a: Point[], b: Point[]) =>
        a.map((p) =>
          Math.min(
            ...b.map((v, i) => segmentDistance(p, v, b[(i + 1) % b.length])),
          ),
        )
      const errors = [
        ...distances(points, profile),
        ...distances(profile, points),
      ]
      if (errors.some((error) => error > 0.12)) continue
      const score = errors.reduce((sum, e) => sum + e * e, 0) / errors.length
      if (!best || score < best.score) best = { anchor, rotation, score }
    }
  }
  return best
}
