import type { BoardHexes } from '../types'
import { HexTerrain } from '../types'

export function getBirdsEyeGridHexes(
  boardHexes: BoardHexes,
  displayedLevels: ReadonlyMap<string, number>,
  viewingLevel: number,
  includeEmptyTable: boolean,
) {
  if (!Number.isFinite(viewingLevel)) return []

  const surfaces = new Map<string, { hex: BoardHexes[string]; level: number }>()
  for (const hex of Object.values(boardHexes)) {
    if (hex.isVerticalClearanceHex) continue

    const isEmptyTableHex =
      hex.terrain === HexTerrain.empty &&
      hex.altitude === 0 &&
      !hex.boardPieceUID
    if (isEmptyTableHex && !includeEmptyTable) continue

    const level = isEmptyTableHex
      ? 0
      : displayedLevels.get(hex.boardPieceUID ?? '')
    if (level === undefined || level > viewingLevel) continue

    const coordinate = `${hex.q},${hex.r}`
    const previous = surfaces.get(coordinate)
    if (
      !previous ||
      level > previous.level ||
      (level === previous.level && hex.altitude > previous.hex.altitude)
    ) {
      surfaces.set(coordinate, { hex, level })
    }
  }

  // Bare table has no other outline in 2D, so it is gridded at every level.
  return [...surfaces.values()]
    .filter(
      ({ hex, level }) =>
        hex.terrain === HexTerrain.empty || viewingLevel - level >= 2,
    )
    .map(({ hex }) => hex)
}
