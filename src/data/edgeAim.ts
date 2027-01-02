import type { BoardHex } from '../types'
import { Pieces } from '../types'
import { HEXGRID_HEX_APOTHEM } from '../utils/constants'
import { cubeToPixel, hexUtilsGetNeighborForRotation } from '../utils/hex-utils'
import { LADDER_SECTOR_HYSTERESIS_FRACTION } from './dragRotation'
import type { IgnoredPieceUIDs } from './ignoredPieceUIDs'
import {
  isPlacementBlocked,
  type PlacementBoard,
  type PlacementPolicy,
  resolvePlacement,
} from './placement'
import { piecesSoFar } from './pieces'

type Point = { x: number; z: number }

/**
 * Which edge of a hex a battlement is aimed at. `over` is the edge the pointer
 * picks; `rotation` is the one used.
 */
export type EdgeAim = {
  hexID: string
  fits: number[]
  over: number
  rotation: number
}

export function getHexEdgeMidpoint(hex: BoardHex, edge: number): Point {
  const step = hexUtilsGetNeighborForRotation(edge)
  const center = cubeToPixel(hex)
  const neighbor = cubeToPixel({
    q: hex.q + step.q,
    r: hex.r + step.r,
    s: hex.s + step.s,
  })
  return {
    x: (center.x + neighbor.x) / 2,
    z: (center.y + neighbor.y) / 2,
  }
}

/** The nearest of these edges; null when there is none. */
export function aimAtEdge(
  previous: EdgeAim | null,
  pointerHex: BoardHex,
  worldPoint: Point,
  fits: number[],
  currentRotation: number,
): EdgeAim | null {
  if (!fits.length) return null
  const same = previous?.hexID === pointerHex.id ? previous : null
  const distance = (edge: number) => {
    const { x, z } = getHexEdgeMidpoint(pointerHex, edge)
    return Math.hypot(worldPoint.x - x, worldPoint.z - z)
  }
  const nearest = fits.reduce((best, edge) =>
    distance(edge) < distance(best) ? edge : best,
  )
  // Hold on to the last pick near the line between two edges.
  const held = same?.over ?? currentRotation
  const over =
    fits.includes(held) &&
    distance(held) <=
      distance(nearest) +
        HEXGRID_HEX_APOTHEM * LADDER_SECTOR_HYSTERESIS_FRACTION +
        1e-5
      ? held
      : nearest
  const rotation =
    same && same.over === over && fits.includes(same.rotation)
      ? same.rotation
      : over
  return { hexID: pointerHex.id, fits, over, rotation }
}
