import measured from './virtualscapeCastleContours.json'
import type { Panel, Point } from './virtualscapePdfVectors'

type Grid = {
  width: number
  rise: number
  pixel(q: number, row: number): Point
  axial(x: number, y: number): Point
}
type Signature = {
  type: number
  rotation: number
  parts: { color: number[]; points: Point[] }[]
}
const signatures = measured as Signature[]
const nearColor = (a: number[], b: number[]) =>
  a.every((c, i) => Math.abs(c - b[i]) <= 2)

// Shapes are measured print geometry, not VirtualScape program source.
// Match every component so gray hex fills cannot become castle pieces alone.
export function recoverCastlePieces(panel: Panel, grid: Grid) {
  const results = new Map<
    string,
    {
      type: number
      rotation: number
      anchor: Point
      shapes: Set<number>
      ambiguous: boolean
      score: number
    }
  >()
  const polygons = panel.shapes.map((s) => {
    const p = [...s.points]
    if (
      p.length > 1 &&
      p[0].every((v, i) => Math.abs(v - p[p.length - 1][i]) < 0.01)
    )
      p.pop()
    return p
  })
  // Printer rounding changes vertices by a fraction of a hex. Score full
  // patterns so a loose edge match cannot move an attachment to its neighbor.
  const matchError = (index: number, expected: Point[]) => {
    const p = polygons[index]
    if (panel.shapes[index].curved || p.length !== expected.length)
      return Infinity
    let best = Infinity
    for (let start = 0; start < p.length; start++)
      for (const direction of [1, -1]) {
        const errors = expected.map((v, i) => {
          const point = p[(start + direction * i + p.length) % p.length]
          return [
            Math.abs(v[0] - point[0]) / grid.width,
            Math.abs(v[1] - point[1]) / grid.rise,
          ]
        })
        if (errors.every((e) => e.every((v) => v < 0.14)))
          best = Math.min(
            best,
            errors.reduce((sum, e) => sum + e[0] ** 2 + e[1] ** 2, 0) /
              p.length,
          )
      }
    return best
  }
  for (const signature of signatures) {
    const primary = signature.parts[0]
    for (let index = 0; index < panel.shapes.length; index++) {
      if (
        !nearColor(panel.shapes[index].color, primary.color) ||
        polygons[index].length !== primary.points.length
      )
        continue
      for (const p of polygons[index]) {
        const anchor = grid.axial(
          p[0] - primary.points[0][0] * grid.width,
          p[1] - primary.points[0][1] * grid.rise,
        )
        const [x, y] = grid.pixel(...anchor)
        const world = (points: Point[]) =>
          points.map(([u, v]): Point => [x + u * grid.width, y + v * grid.rise])
        if (!Number.isFinite(matchError(index, world(primary.points)))) continue
        const parts = signature.parts.map((part) =>
          panel.shapes.flatMap((s, i) => {
            if (!nearColor(s.color, part.color)) return []
            const error = matchError(i, world(part.points))
            return Number.isFinite(error) ? [{ index: i, error }] : []
          }),
        )
        if (parts.some((part) => !part.length)) continue
        let type = signature.type
        let ambiguous = type === 16401
        if (type >= 16101 && type <= 16103) {
          const labels = panel.words.filter(
            (w) =>
              /^(B|9)$/.test(w.text) &&
              Math.abs(w.center[0] - x) / grid.width < 0.4 &&
              Math.abs(w.center[1] - y) / grid.rise < 0.4,
          )
          const label = labels[labels.length - 1]
          const base = label?.text === 'B'
          if (!label) ambiguous = true
          if (!base) type += 100
        }
        const shapes = new Set(parts.flat().map((p) => p.index))
        const score =
          parts.reduce(
            (sum, p) => sum + Math.min(...p.map((v) => v.error)),
            0,
          ) / parts.length
        const key = [type, ...[...shapes].sort((a, b) => a - b)].join(',')
        const existing = results.get(key)
        if (existing) {
          existing.ambiguous ||= ambiguous
          if (
            Math.abs(existing.score - score) < 0.0008 &&
            (existing.rotation !== signature.rotation ||
              existing.anchor.some((v, i) => v !== anchor[i]))
          )
            existing.ambiguous = true
          if (score < existing.score) {
            existing.rotation = signature.rotation
            existing.anchor = anchor
            existing.score = score
          }
        } else
          results.set(key, {
            type,
            rotation: signature.rotation,
            anchor,
            shapes,
            score,
            ambiguous,
          })
      }
    }
  }
  return [...results.values()]
}
