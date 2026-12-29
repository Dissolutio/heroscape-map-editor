import type { CubeCoordinate } from '../types'
import { getScreenPoint } from '../world/drag/dragController'

/** More than this looks like a swarm, and slows a phone down. */
export const MAX_FLIGHTS = 12

/**
 * Shows deleted pieces flying back to the dock (see useDockReturn). Call it
 * before deleting. Pieces out of view don't fly.
 */
export function flyToDock(
  pieces: { id: string; hex: CubeCoordinate & { altitude: number } }[],
) {
  let flights = 0
  for (const { id, hex } of pieces) {
    const point = getScreenPoint(hex)
    if (!point?.visible) continue
    window.dispatchEvent(
      new CustomEvent('dock-return', {
        detail: { x: point.x, y: point.y, id, index: 0 },
      }),
    )
    flights++
    if (flights === MAX_FLIGHTS) return
  }
}
