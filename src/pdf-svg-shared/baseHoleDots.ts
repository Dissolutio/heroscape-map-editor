import { hasHoledHexBases } from '../data/seatedObstacles'
import type { Point } from '../types'
import { SVG_HEX_APOTHEM, SVG_HEX_RADIUS } from '../utils/constants'

export const BASE_HOLE_DOT_RADIUS = SVG_HEX_RADIUS * 0.08
const DOT_DISTANCE = SVG_HEX_RADIUS * 0.65

// North-west, north-east and south: every other corner. On a 3-hex outcrop
// these include the outermost corner of each hex. SVG y points down.
const holeOffsets: Point[] = [-150, -30, 90].map((degrees) => ({
  x: DOT_DISTANCE * Math.cos((degrees * Math.PI) / 180),
  y: DOT_DISTANCE * Math.sin((degrees * Math.PI) / 180),
}))

const hexCenters: Point[] = [
  { x: 0, y: 0 },
  { x: 2 * SVG_HEX_APOTHEM, y: 0 },
  { x: SVG_HEX_APOTHEM, y: 1.5 * SVG_HEX_RADIUS },
]

/**
 * Where the pegs of a contemporary outcrop go into its 1-hex bases, so that
 * builders can turn the bases the right way. For the unrotated piece, from the
 * middle of its origin hex: draw them inside whatever rotates the piece.
 * Drawn in the PDF and on flat tiles. The 2D view and SVG export leave them
 * out on purpose.
 */
export function getBaseHoleDots(
  inventoryID: string,
  size: number,
  setsUsed: readonly string[] = [],
): Point[] {
  if (!hasHoledHexBases(inventoryID, setsUsed)) return []
  return hexCenters
    .slice(0, size)
    .flatMap((center) =>
      holeOffsets.map(({ x, y }) => ({ x: center.x + x, y: center.y + y })),
    )
}
