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
 * Which battlement a dragged Fortress Banner points at. `over` is the edge the
 * pointer picks; `rotation` is the one used, which differs after turning by
 * hand and until the pointer picks another edge.
 */
export type FortressBannerAim = {
  hexID: string
  fits: number[]
  over: number
  rotation: number
}

/** The rotations at which a banner mounts when the pointer is on this hex. */
export function getFortressBannerFits(
  pointerHex: BoardHex,
  board: PlacementBoard,
  ignoreUID?: IgnoredPieceUIDs,
  policy?: PlacementPolicy,
) {
  const banner = piecesSoFar[Pieces.fortressBanner]
  return [0, 1, 2, 3, 4, 5].filter(
    (rotation) =>
      !isPlacementBlocked(
        resolvePlacement(banner, pointerHex, rotation, board, {
          ignoreUID,
          policy,
        }),
      ),
  )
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

/** The nearest edge with a battlement to mount on; null when there is none. */
export function aimFortressBanner(
  previous: FortressBannerAim | null,
  pointerHex: BoardHex,
  worldPoint: Point,
  fits: number[],
  currentRotation: number,
): FortressBannerAim | null {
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

/** The next battlement round the hex; null when there is only one. */
export function turnFortressBannerAim(
  aim: FortressBannerAim,
  step: -1 | 1,
): FortressBannerAim | null {
  if (aim.fits.length < 2) return null
  const index = aim.fits.indexOf(aim.rotation)
  const rotation = aim.fits[(index + step + aim.fits.length) % aim.fits.length]
  return { ...aim, rotation }
}
