import type { CubeCoordinate } from '../types'
import { getBoardHex3DCoords, genBoardHexID } from '../utils/map-utils'

const neighbors = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
] as const

export function findNearestFittingTableHex(
  tableHexes: ReadonlySet<string>,
  point: { x: number; z: number },
  fits: (coords: CubeCoordinate) => boolean,
): CubeCoordinate | null {
  const candidates = [...tableHexes]
    .map((id) => {
      const [altitude, q, r] = id.split('~').map(Number)
      if (altitude !== 0 || q === undefined || r === undefined) return null
      const coords = { q, r, s: -q - r }
      const center = getBoardHex3DCoords({ ...coords, altitude: 0 })
      return {
        coords,
        distance: (center.x - point.x) ** 2 + (center.z - point.z) ** 2,
      }
    })
    .filter((candidate) => candidate !== null)
    .sort((a, b) => a.distance - b.distance)

  for (const candidate of candidates) {
    if (fits(candidate.coords)) return candidate.coords
  }
  return null
}

export function footprintTouchesTableEdge(
  footprint: readonly CubeCoordinate[],
  tableHexes: ReadonlySet<string>,
): boolean {
  return footprint.some(({ q, r, s }) =>
    neighbors.some(([dq, dr]) => {
      const nextQ = q + dq
      const nextR = r + dr
      return !tableHexes.has(
        genBoardHexID({
          q: nextQ,
          r: nextR,
          s: s - dq - dr,
          altitude: 0,
        }),
      )
    }),
  )
}
