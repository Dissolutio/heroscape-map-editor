import type { BoardHexes, BoardPiece } from '../types'
import { HexTerrain } from '../types'
import { piecesSoFar } from '../data/pieces'
import {
  getPieceFootprintCells,
  hasCellFootprint,
} from '../data/hexGrid/pieceCells'
import {
  nodesForEdge,
  nodeToWorldPoint,
  type HexEdgeId,
  type HexNodeId,
} from '../data/hexGrid/edgesAndNodes'
import { isSolidTerrainHex } from '../utils/board-utils'
import { cubeToPixel } from '../utils/hex-utils'
import type { Surface } from './movement'
import { column } from './movement'

type Point = { x: number; y: number; z: number }
type Polygon = { x: number; y: number }[]
export type Blocker = {
  name: string
  shape: Polygon
  bottom: number
  top: number
  approximate: boolean
}
const extents = new WeakMap<
  Blocker,
  { left: number; right: number; top: number; bottom: number }
>()
function bounds(b: Blocker) {
  let value = extents.get(b)
  if (!value) {
    value = {
      left: Math.min(...b.shape.map((p) => p.x)),
      right: Math.max(...b.shape.map((p) => p.x)),
      top: Math.min(...b.shape.map((p) => p.y)),
      bottom: Math.max(...b.shape.map((p) => p.y)),
    }
    extents.set(b, value)
  }
  return value
}
type Hit = { blocker: Blocker; at: number }
export type SightResult = {
  visible: boolean
  blocker?: Blocker
  ray: { from: Point; to: Point }
  approximate: boolean
  tested: number
}

function polygon(x: number, y: number, radius: number): Polygon {
  return Array.from({ length: 6 }, (_, i) => {
    const angle = ((60 * i - 90) * Math.PI) / 180
    return { x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle) }
  })
}
function edgePolygon(
  a: { x: number; y: number },
  b: { x: number; y: number },
): Polygon {
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const dx = ((b.y - a.y) / length) * 0.045,
    dy = (-(b.x - a.x) / length) * 0.045
  return [
    { x: a.x + dx, y: a.y + dy },
    { x: b.x + dx, y: b.y + dy },
    { x: b.x - dx, y: b.y - dy },
    { x: a.x - dx, y: a.y - dy },
  ]
}

/** Placement cells approximate model shapes. Solid terrain uses full tile prisms. */
export function sightScene(hexes: BoardHexes, pieces: BoardPiece[]) {
  const blockers: Blocker[] = []
  const pieceColumns = new Map<string, Map<string, { x: number; y: number }>>()
  for (const h of Object.values(hexes)) {
    if (h.boardPieceUID && !h.isVerticalClearanceHex) {
      let columns = pieceColumns.get(h.boardPieceUID)
      if (!columns) {
        columns = new Map()
        pieceColumns.set(h.boardPieceUID, columns)
      }
      columns.set(column(h), cubeToPixel(h))
    }
    if (!isSolidTerrainHex(h.terrain) || h.isVerticalClearanceHex) continue
    const { x, y } = cubeToPixel(h)
    blockers.push({
      name: `${piecesSoFar[h.inventoryID]?.title ?? h.terrain} at ${column(h)}, level ${h.altitude}`,
      shape: polygon(x, y, 1),
      bottom: h.altitude - 1,
      top: h.altitude,
      approximate: false,
    })
  }
  for (const piece of pieces) {
    const def = piecesSoFar[piece.inventoryID]
    if (
      !def ||
      def.isOverlayPiece ||
      isSolidTerrainHex(def.terrain) ||
      def.terrain === HexTerrain.voidMat
    )
      continue
    const cells = hasCellFootprint(piece.inventoryID)
      ? getPieceFootprintCells(piece, hexes, pieces)
      : []
    for (const cell of cells) {
      if (cell.isBlocking || cell.top <= cell.bottom) continue
      if (cell.cell.startsWith('edge:')) {
        const [a, b] = nodesForEdge(cell.cell as HexEdgeId).map((node) =>
          nodeToWorldPoint(node),
        )
        blockers.push({
          name: `${def.title} at ${column(piece.pieceCoords)}`,
          shape: edgePolygon({ x: a.x, y: a.z }, { x: b.x, y: b.z }),
          bottom: cell.bottom,
          top: cell.top,
          approximate: true,
        })
      } else if (cell.cell.startsWith('node:')) {
        const point = nodeToWorldPoint(cell.cell as HexNodeId)
        blockers.push({
          name: `${def.title} at ${column(piece.pieceCoords)}`,
          shape: polygon(point.x, point.z, 0.2),
          bottom: cell.bottom,
          top: cell.top,
          approximate: true,
        })
      } else if (cell.cell.startsWith('hex:')) {
        const { x, y } = cubeToPixel(cell.hexes[0])
        blockers.push({
          name: `${def.title} at ${column(cell.hexes[0])}`,
          shape: polygon(x, y, 1),
          bottom: cell.bottom,
          top: cell.top,
          approximate: true,
        })
      }
    }
    if (cells.length) continue
    // Existing occupied columns stand in for irregular models such as trees.
    const columns =
      pieceColumns.get(piece.uid) ?? new Map<string, { x: number; y: number }>()
    for (const [key, { x, y }] of columns) {
      if (def.height > 0)
        blockers.push({
          name: `${def.title} at ${key}`,
          shape: polygon(x, y, 1),
          bottom: piece.altitude,
          top: piece.altitude + def.height,
          approximate: true,
        })
    }
  }
  return blockers
}

/** Clip a ray segment to a convex prism. A tangency does not occlude. */
function intersect(from: Point, to: Point, b: Blocker): number | undefined {
  const box = bounds(b)
  if (
    Math.max(from.x, to.x) < box.left ||
    Math.min(from.x, to.x) > box.right ||
    Math.max(from.y, to.y) < box.top ||
    Math.min(from.y, to.y) > box.bottom ||
    Math.max(from.z, to.z) < b.bottom ||
    Math.min(from.z, to.z) > b.top
  )
    return
  let lo = 0,
    hi = 1
  const clip = (p: number, q: number) => {
    if (Math.abs(p) < 1e-10) return q >= -1e-9
    const t = q / p
    if (p < 0) lo = Math.max(lo, t)
    else hi = Math.min(hi, t)
    return lo <= hi
  }
  const dz = to.z - from.z
  if (!clip(-dz, from.z - b.bottom) || !clip(dz, b.top - from.z)) return
  for (let i = 0; i < b.shape.length; i++) {
    const a = b.shape[i],
      c = b.shape[(i + 1) % b.shape.length]
    const ex = c.x - a.x,
      ey = c.y - a.y
    const crossStart = ex * (from.y - a.y) - ey * (from.x - a.x)
    const crossDelta = ex * (to.y - from.y) - ey * (to.x - from.x)
    if (!clip(-crossDelta, crossStart)) return
  }
  if (hi - lo < 1e-7 || hi <= 1e-7 || lo >= 1 - 1e-7) return
  return Math.max(lo, 0)
}

export function lineOfSight(
  scene: Blocker[],
  source: Surface,
  target: Surface,
  sourceHeight: number,
  targetHeight: number,
): SightResult {
  const a = cubeToPixel(source),
    b = cubeToPixel(target)
  const from = { x: a.x, y: a.y, z: source.level + sourceHeight - 0.5 }
  // A fixed generic figure. Sample its central axis and six sides at four
  // heights, so the same inputs always produce the same answer.
  const samples: Point[] = []
  for (const fraction of [0.2, 0.4, 0.6, 0.8, 1]) {
    const z = target.level + Math.max(0.15, (targetHeight - 0.25) * fraction)
    samples.push({ x: b.x, y: b.y, z })
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3
      samples.push({
        x: b.x + 0.26 * Math.cos(angle),
        y: b.y + 0.26 * Math.sin(angle),
        z,
      })
    }
  }
  const counts = new Map<
    Blocker,
    { count: number; first: Hit; sample: Point }
  >()
  let firstClear: Point | undefined
  for (const to of samples) {
    let first: Hit | undefined
    for (const blocker of scene) {
      const at = intersect(from, to, blocker)
      if (at !== undefined && (!first || at < first.at)) first = { blocker, at }
    }
    if (!first) {
      firstClear = to
      break
    }
    const prior = counts.get(first.blocker)
    if (prior) prior.count++
    else counts.set(first.blocker, { count: 1, first, sample: to })
  }
  const common = [...counts.values()].sort(
    (x, y) => y.count - x.count || x.first.at - y.first.at,
  )[0]
  const blockedEnd = common && {
    x: from.x + (common.sample.x - from.x) * common.first.at,
    y: from.y + (common.sample.y - from.y) * common.first.at,
    z: from.z + (common.sample.z - from.z) * common.first.at,
  }
  return {
    visible: !!firstClear,
    blocker: firstClear ? undefined : common?.first.blocker,
    ray: { from, to: firstClear ?? blockedEnd ?? samples[0] },
    approximate: true,
    tested: firstClear ? samples.indexOf(firstClear) + 1 : samples.length,
  }
}
