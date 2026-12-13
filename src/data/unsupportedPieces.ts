import type { BoardHexes, BoardPieces } from '../types'
import { Pieces } from '../types'
import { getPieceSupport } from './pieceSupport'
import { isPortAddonPieceID } from './portPieces'

/**
 * The derived (never saved) amber set: port add-ons missing pillar ports and
 * Ship Walls whose interlocks are not on solid land. The Ship Bow stands on
 * its own and is never listed.
 *
 * The query is shared with strict placement; these exceptional families still
 * remain accepted there when this derived check reports unsupported.
 */
export function getUnsupportedPieceUIDs(board: {
  boardHexes: BoardHexes
  boardPieces: BoardPieces
}): string[] {
  const portAddons = board.boardPieces.filter((piece) =>
    isPortAddonPieceID(piece.inventoryID),
  )
  const shipWalls = board.boardPieces.filter(
    (piece) => piece.inventoryID === Pieces.shipWall,
  )
  return [...portAddons, ...shipWalls]
    .filter((piece) => !getPieceSupport(board, piece).supported)
    .map(({ uid }) => uid)
}
