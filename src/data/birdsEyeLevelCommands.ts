import { HexTerrain, type BoardPiece } from '../types'
import { HEXGRID_MAX_ALTITUDE } from '../utils/constants'
import { getCycleableLevels, getTopViewLevel } from '../utils/map-utils'
import { applyPieceMoves, type MovePieceArgs } from './movePieces'
import type { ObjectiveMarker } from './objectiveMarkers'
import { GLYPH_SURFACE_MESSAGE } from './overlayCellConflicts'
import { piecesSoFar } from './pieces'
import {
  type PlacementBoard,
  evaluatePlacement,
  placementBlockedMessages,
} from './placement'
import {
  getPieceDisplayedLevel,
  getPlacementAltitudeForDisplayedLevel,
} from './placementLevels'
import { includeSeatedMoves } from './seatedObstacles'

/**
 * The level Bird's eye opens a map at. Its pen places on exactly the viewing
 * level, and no land fits on level 0 (the bare table), so a map with nothing
 * on it starts at level 1. Other maps keep the level they have.
 */
export function getStartingViewingLevel({
  boardPieces,
  viewingLevel,
}: {
  boardPieces: readonly BoardPiece[]
  viewingLevel: number
}) {
  return boardPieces.length === 0 ? 1 : viewingLevel
}

/**
 * The levels to step through in Bird's eye. There is always one more above, on
 * and beyond the map: the upper deck of a ship is far above its hull.
 */
export function getBirdsEyeLevels(
  board: PlacementBoard,
  viewingLevel: number,
  markers?: readonly Pick<ObjectiveMarker, 'anchor'>[],
) {
  const top = getTopViewLevel(board.boardPieces, board.boardHexes, markers)
  const maximum = Math.min(
    HEXGRID_MAX_ALTITUDE,
    Math.floor(Math.max(top, viewingLevel)) + 1,
  )
  const levels = [
    ...getCycleableLevels(board.boardPieces, board.boardHexes),
    ...Array.from(
      { length: Math.max(0, maximum - Math.floor(top)) },
      (_, i) => Math.floor(top) + 1 + i,
    ),
    viewingLevel,
  ]
    .filter((level) => level >= 0 && level <= maximum)
    .filter((level, index, all) => all.indexOf(level) === index)
    .sort((a, b) => a - b)
  return { levels, maximum }
}

export function planBirdsEyeLevelMove(
  board: PlacementBoard & { conflictedPieceUIDs: string[] },
  selected: readonly BoardPiece[],
  anchorUID: string,
  targetLevel: number,
): { moves: MovePieceArgs[] } | { error: string } {
  const anchor = selected.find((piece) => piece.uid === anchorUID)
  const anchorPiece = anchor && piecesSoFar[anchor.inventoryID]
  if (!anchor || !anchorPiece)
    return { error: 'Selected piece is unavailable.' }
  const delta = targetLevel - getPieceDisplayedLevel(anchorPiece, anchor, board)
  const ignored = selected.map((piece) => piece.uid)
  const moves: MovePieceArgs[] = []
  for (const bp of selected) {
    const piece = piecesSoFar[bp.inventoryID]
    if (!piece) return { error: 'Selected piece is unavailable.' }
    if (piece.terrain === HexTerrain.voidMat && delta !== 0) {
      return { error: 'Void Mats and Markers must remain on the table.' }
    }
    const expectedLevel = getPieceDisplayedLevel(piece, bp, board) + delta
    const altitude =
      selected.length > 1
        ? bp.altitude + delta
        : getPlacementAltitudeForDisplayedLevel(
            piece,
            bp.pieceCoords,
            bp.rotation,
            expectedLevel,
            board,
            ignored,
          )
    if (altitude === null) {
      return { error: 'That selection cannot move to the requested level.' }
    }
    const evaluation = evaluatePlacement(
      board,
      {
        piece,
        coords: bp.pieceCoords,
        altitude,
        rotation: bp.rotation,
        rule: 'default',
      },
      { ignoreUID: ignored, checkHeightBounds: true },
    )
    // A glyph's land can be moving with it: the applied move below decides.
    const isGroupGlyph =
      selected.length > 1 && evaluation.reason === GLYPH_SURFACE_MESSAGE
    if (evaluation.status === 'blocked' && !isGroupGlyph) {
      return {
        error:
          placementBlockedMessages[
            evaluation.reason as keyof typeof placementBlockedMessages
          ] ??
          evaluation.reason ??
          'That selection cannot move to the requested level.',
      }
    }
    moves.push({
      uid: bp.uid,
      newPieceCoords: bp.pieceCoords,
      newAltitude: altitude,
    })
  }
  const expanded = includeSeatedMoves(
    moves,
    board.boardHexes,
    board.boardPieces,
    board.setsUsed,
  )
  const result = applyPieceMoves(board, expanded)
  if (
    !result ||
    expanded.some((move) => {
      const piece = result.boardPieces.find((bp) => bp.uid === move.uid)
      return !piece || piece.altitude !== move.newAltitude
    })
  ) {
    return { error: 'That selection cannot move to the requested level.' }
  }
  for (const original of selected) {
    const piece = piecesSoFar[original.inventoryID]
    const moved = result.boardPieces.find((bp) => bp.uid === original.uid)
    if (
      !piece ||
      !moved ||
      getPieceDisplayedLevel(piece, moved, result) !==
        getPieceDisplayedLevel(piece, original, board) + delta
    ) {
      return { error: 'That selection cannot move to the requested level.' }
    }
  }
  return { moves }
}
