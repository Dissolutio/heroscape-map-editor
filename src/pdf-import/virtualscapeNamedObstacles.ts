import contours from './virtualscapeTerrainContours.json'
import wallContours from './virtualscapeFortifiedWallContours.json'
import { containsPoint, type Panel, type Point } from './virtualscapePdfVectors'
import { threeHexHeightPatterns } from './virtualscapeHeightPatterns'

type Grid = {
  width: number
  rise: number
  pixel(q: number, row: number): Point
  axial(x: number, y: number): Point
  cellsIn(shape: Panel['shapes'][number]): Point[]
}
type Recovered = {
  name: string
  anchor: Point
  rotation: number
  index: number
  ambiguous: boolean
}
export const namedObstacleColors = [
  [210, 230, 220],
  [150, 95, 175],
  [80, 50, 45],
  [130, 150, 90],
  [110, 120, 90],
  [225, 190, 60],
]
const near = (a: number[], b: number[]) =>
  a.every((v, i) => Math.abs(v - b[i]) <= 2)
const footprints = contours as unknown as Record<number, [number, Point[]][]>

function rotateMark(mark: Point[], rotation: number, three: boolean): Point[] {
  const points = mark.map((p) => [...p] as Point)
  const cells: Point[] = three
    ? [
        [0, 0],
        [1, 0],
        [0, 1],
      ]
    : [[0, 0]]
  for (let turn = 0; turn < rotation; turn++) {
    for (const p of points)
      [p[0], p[1]] = [p[0] / 2 - (3 * p[1]) / 4, p[0] + p[1] / 2]
    for (const p of cells) [p[0], p[1]] = [-p[1], p[0] + p[1]]
  }
  const [q, r] = cells.sort((a, b) => a[1] - b[1] || a[0] - b[0])[0]
  return points.map(([x, y]) => [x - q - r / 2, y - r])
}
function markedRotations(
  panel: Panel,
  grid: Grid,
  anchor: Point,
  choices: number[],
  color: number[],
  mark: Point[],
  three = false,
) {
  const [x, y] = grid.pixel(...anchor)
  return choices.filter((rotation) => {
    const expected = rotateMark(mark, rotation, three)
    return (panel.strokes ?? []).some((stroke) => {
      if (!near(stroke.color, color)) return false
      const points = stroke.points.map(([u, v]) => [
        (u - x) / grid.width,
        (v - y) / grid.rise,
      ])
      return [0, 1].some((start) =>
        expected.every(
          (p, i) =>
            Math.hypot(
              p[0] - points[(start + i) % 2][0],
              p[1] - points[(start + i) % 2][1],
            ) < 0.12,
        ),
      )
    })
  })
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
function wallMatch(shape: Panel['shapes'][number], grid: Grid) {
  if (shape.curved || shape.points.length < 16 || shape.points.length > 30)
    return
  let best: { anchor: Point; rotation: number; score: number } | undefined
  for (const [rotation, profile] of wallContours as [number, Point[]][]) {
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

export function recoverNamedObstacles(panel: Panel, grid: Grid): Recovered[] {
  const results: Recovered[] = []
  for (const [index, shape] of panel.shapes.entries()) {
    const color = shape.color
    if (
      ![
        ...namedObstacleColors,
        [178, 178, 178],
        [255, 255, 0],
        [120, 255, 120],
      ].some((rgb) => near(color, rgb))
    )
      continue
    if (near(color, [110, 120, 90])) {
      const wall = wallMatch(shape, grid)
      if (wall)
        results.push({
          name: 'custom.gi_joe_wall',
          anchor: wall.anchor,
          rotation: wall.rotation,
          index,
          ambiguous: false,
        })
      continue
    }
    const cells = grid.cellsIn(shape),
      anchor = cells[0]
    if (!anchor || ![1, 3].includes(cells.length)) continue
    const words = panel.words.filter((w) =>
      containsPoint(shape.points, w.center),
    )
    const labels = words
      .map((w) => Number(w.text.replace(/\s/g, '')))
      .filter((n) => Number.isFinite(n))
    let name: string | undefined,
      identityInferred = false
    let marker: { color: number[]; points: Point[] } | undefined
    if (near(color, [210, 230, 220]) && cells.length === 1) {
      if (labels.includes(12)) name = 'core.snow_tree_12'
      else if (labels.includes(10) || !labels.length) {
        name = 'core.snow_tree_10'
        identityInferred = !labels.includes(10)
      }
    } else if (near(color, [150, 95, 175])) {
      if (cells.length === 3) {
        name = 'custom.ancient_shroudshroom'
        marker = {
          color: [217, 199, 227],
          points: [
            [0.5, 0.37],
            [0.5, 0.72],
          ],
        }
      } else {
        name = labels.includes(8)
          ? 'custom.mature_shroudshroom'
          : 'custom.young_shroudshroom'
        identityInferred = !labels.includes(8) && !labels.includes(6)
        marker = {
          color: [217, 199, 227],
          points: [
            [0, 0.3],
            [0, 0.57],
          ],
        }
      }
    } else if (
      near(color, [178, 178, 178]) &&
      cells.length === 3 &&
      labels.some((n) => [5, 7, 9].includes(n))
    )
      name = 'core.cov_outcrop_3'
    else if (near(color, [80, 50, 45]))
      name = cells.length === 3 ? 'core.lava_outcrop_3' : 'core.lava_outcrop_1'
    else if (near(color, [130, 150, 90]))
      name =
        cells.length === 3 ? 'core.toxic_outcrop_3' : 'core.toxic_outcrop_1'
    else if (near(color, [225, 190, 60]) && cells.length === 1)
      name = 'custom.aoa_treasure_glyph'
    else if (
      near(color, [255, 255, 0]) &&
      cells.length === 1 &&
      labels.includes(10)
    ) {
      name = 'core.gale_bush'
      marker = {
        color: [89, 89, 0],
        points: [
          [0, 0],
          [0.5, 0],
        ],
      }
    } else if (near(color, [120, 255, 120]) && cells.length === 1) {
      const hasGaleLine =
        markedRotations(
          panel,
          grid,
          anchor,
          [0, 1, 2, 3, 4, 5],
          [41, 89, 41],
          [
            [0, 0],
            [0.5, 0],
          ],
        ).length > 0
      if (labels.includes(13) || hasGaleLine) {
        name = labels.includes(15)
          ? 'core.gale_palm_16'
          : labels.includes(14)
            ? 'core.gale_palm_15'
            : 'core.gale_palm_14'
        identityInferred = !labels.some((n) => [13, 14, 15].includes(n))
        marker = {
          color: [41, 89, 41],
          points: [
            [0, 0],
            [0.5, 0],
          ],
        }
      }
    }
    if (!name) continue
    const choices = footprints[cells.length === 3 ? 13003 : 1001]
      .filter(
        ([, footprint]) =>
          footprint.length === cells.length &&
          footprint.every(([q, r]) =>
            cells.some(([u, v]) => u - anchor[0] === q && v - anchor[1] === r),
          ),
      )
      .map(([rotation]) => rotation)
    if (!choices.length) continue
    let rotations = choices
    if (cells.length === 3 && name.includes('outcrop')) {
      const heights = new Map<string, number>()
      for (const word of words) {
        const [q, r] = grid.axial(...word.center)
        heights.set(
          [q - anchor[0], r - anchor[1]].join(','),
          Number(word.text.replace(/\s/g, '')),
        )
      }
      const labelled = choices.filter((rotation) =>
        threeHexHeightPatterns[rotation].every(
          ([q, r, height]) => heights.get([q, r].join(',')) === height,
        ),
      )
      if (labelled.length) rotations = labelled
    }
    if (marker) {
      const marked = markedRotations(
        panel,
        grid,
        anchor,
        rotations,
        marker.color,
        marker.points,
        cells.length === 3,
      )
      if (marked.length) rotations = marked
    }
    results.push({
      name,
      anchor,
      rotation: Math.min(...rotations),
      index,
      ambiguous: identityInferred || rotations.length > 1,
    })
  }
  return results
}
