import { Pieces } from '../types'

const TICALLA_JUNGLE_PIECES: ReadonlySet<string> = new Set([
  Pieces.brush9,
  Pieces.palm14,
  Pieces.palm15,
  Pieces.palm16,
])

export const isTicallaJungle = (inventoryID: string) =>
  TICALLA_JUNGLE_PIECES.has(inventoryID)

/** The Ticalla marker points toward the top vertex, clear of the height label. */
export function getTicallaOrientationLine(radius: number, borderWidth: number) {
  return {
    x1: 0,
    y1: -radius * 0.55,
    x2: 0,
    y2: -(radius - borderWidth),
  }
}
