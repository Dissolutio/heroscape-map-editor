import { useMemo } from 'react'
import { piecesSoFar } from '../data/pieces'
import { getPieceDisplayedLevel } from '../data/placementLevels'
import useBoundStore from '../store/store'
import type { BoardPiece } from '../types'

/** The level a piece is seen at, as the level bar and the desktop panel count it. */
export function usePieceLevel(boardPiece: BoardPiece | undefined) {
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const hexMap = useBoundStore((s) => s.hexMap)
  return useMemo(() => {
    if (!boardPiece) return 0
    const piece = piecesSoFar[boardPiece.inventoryID]
    return piece
      ? getPieceDisplayedLevel(piece, boardPiece, {
          boardHexes,
          boardPieces,
          hexMap,
        })
      : boardPiece.altitude
  }, [boardHexes, boardPiece, boardPieces, hexMap])
}
