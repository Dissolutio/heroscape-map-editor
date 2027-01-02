import type { BoardHexes, CubeCoordinate } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { genBoardHexID } from '../utils/map-utils'
import type { PlacementPolicy } from './placement'

/**
 * Glyphs, start zones and objective markers are stored at the height of the
 * surface they lie on. On screen they are one level above it, as in
 * VirtualScape and like every other piece. On a half-level fluid (1.5) that is
 * the next whole level (2).
 */
export const getOverlayLevel = (altitude: number) => Math.floor(altitude) + 1

/** The stored height of an overlay on `level`, or null where none can be. */
export function getOverlayAltitudeForLevel(
  level: number,
  coords: CubeCoordinate,
  boardHexes: BoardHexes,
) {
  if (!Number.isInteger(level) || level < 1) return null
  const half = boardHexes[genBoardHexID({ ...coords, altitude: level - 0.5 })]
  const isHalfSurface =
    half?.isCap === true &&
    (isSolidTerrainHex(half.terrain) || isFluidTerrainHex(half.terrain))
  return isHalfSurface ? level - 0.5 : level - 1
}

/** Where a marker aimed at a hex goes: 2D has one level, 3D takes the hit. */
export function getMarkerTargetAltitude(
  policy: PlacementPolicy,
  hitAltitude: number,
  coords: CubeCoordinate,
  boardHexes: BoardHexes,
) {
  if (policy.mode !== 'exact') return hitAltitude
  // Level 0 is under everything: no surface there, so it is refused.
  return (
    getOverlayAltitudeForLevel(policy.displayedLevel, coords, boardHexes) ?? -1
  )
}
