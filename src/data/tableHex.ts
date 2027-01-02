import type { BoardHex, BoardHexes, CubeCoordinate, HexMap } from '../types'
import { createEmptyBoardHex } from '../utils/hex-gen'
import { genBoardHexID } from '../utils/map-utils'

export const INFINITE_MAP_COORDINATE_LIMIT = 100_000

export function isWithinInfiniteMapCoordinateLimit({
  q,
  r,
  s,
}: CubeCoordinate): boolean {
  return (
    Number.isInteger(q) &&
    Number.isInteger(r) &&
    Number.isInteger(s) &&
    q + r + s === 0 &&
    Math.max(Math.abs(q), Math.abs(r), Math.abs(s)) <=
      INFINITE_MAP_COORDINATE_LIMIT
  )
}

/**
 * Returns the level-zero table hex at these coordinates. Bounded maps use
 * their existing generated cells; infinite maps synthesize an empty one.
 */
export function getTableHex(
  hexMap: Pick<HexMap, 'shape'>,
  boardHexes: BoardHexes,
  coords: CubeCoordinate,
): BoardHex | undefined {
  if (
    hexMap.shape === 'infinite' &&
    !isWithinInfiniteMapCoordinateLimit(coords)
  ) {
    return undefined
  }
  const existing = boardHexes[genBoardHexID({ ...coords, altitude: 0 })]
  if (existing) return existing
  return hexMap.shape === 'infinite' ? createEmptyBoardHex(coords) : undefined
}
