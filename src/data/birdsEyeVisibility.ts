import type { BoardHexes, BoardPiece } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import type { PlacementBoard } from './placement'
import { getPieceDisplayedLevel } from './placementLevels'
import { piecesSoFar } from './pieces'

export type BirdsEyeVisibility = 'lower' | 'current' | 'ghost' | 'hidden'

export function classifyBirdsEyeLevel(
  level: number,
  viewingLevel: number,
  onionSkin: boolean,
): BirdsEyeVisibility {
  if (level < viewingLevel) return 'lower'
  if (level === viewingLevel) return 'current'
  return onionSkin ? 'ghost' : 'hidden'
}

export function classifyBirdsEyePiece(
  piece: BoardPiece,
  board: PlacementBoard,
  viewingLevel: number,
  onionSkin: boolean,
): BirdsEyeVisibility {
  return classifyBirdsEyeLevel(
    getPieceDisplayedLevel(piecesSoFar[piece.inventoryID], piece, board),
    viewingLevel,
    onionSkin,
  )
}

export function classifyBirdsEyePieces(
  board: PlacementBoard,
  viewingLevel: number,
  onionSkin: boolean,
): Map<string, BirdsEyeVisibility> {
  const surfaces = new Map<string, number>()
  for (const hex of Object.values(board.boardHexes)) {
    if (!hex.boardPieceUID || hex.isVerticalClearanceHex) continue
    const previous = surfaces.get(hex.boardPieceUID)
    if (previous === undefined || hex.altitude > previous) {
      surfaces.set(hex.boardPieceUID, hex.altitude)
    }
  }
  return new Map(
    board.boardPieces.map((piece) => {
      const definition = piecesSoFar[piece.inventoryID]
      const surface =
        isSolidTerrainHex(definition.terrain) ||
        isFluidTerrainHex(definition.terrain)
          ? surfaces.get(piece.uid)
          : undefined
      return [
        piece.uid,
        classifyBirdsEyeLevel(
          surface ?? getPieceDisplayedLevel(definition, piece, board),
          viewingLevel,
          onionSkin,
        ),
      ]
    }),
  )
}

export function partitionBirdsEyeGeometry(
  boardHexes: BoardHexes,
  boardPieces: BoardPiece[],
  visibilityByUID: ReadonlyMap<string, BirdsEyeVisibility>,
) {
  const result = {
    lower: { pieces: [] as BoardPiece[], hexes: {} as BoardHexes },
    current: { pieces: [] as BoardPiece[], hexes: {} as BoardHexes },
    ghost: { pieces: [] as BoardPiece[], hexes: {} as BoardHexes },
  }
  for (const piece of boardPieces) {
    const visibility = visibilityByUID.get(piece.uid)
    if (visibility && visibility !== 'hidden') {
      result[visibility].pieces.push(piece)
    }
  }
  for (const hex of Object.values(boardHexes)) {
    const visibility = visibilityByUID.get(hex.boardPieceUID ?? '')
    if (visibility && visibility !== 'hidden') {
      result[visibility].hexes[hex.id] = hex
    }
  }
  return result
}
