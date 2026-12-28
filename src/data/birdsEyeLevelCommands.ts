import { HexTerrain, type BoardPiece } from '../types'
import { HEXGRID_MAX_ALTITUDE } from '../utils/constants'
import { getBoardPiecesMaxLevel, getCycleableLevels } from '../utils/map-utils'
import { applyPieceMoves, type MovePieceArgs } from './movePieces'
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

export function getBirdsEyeLevels(
  board: PlacementBoard,
  viewingLevel: number,
  hasSelection: boolean,
) {
  const top = getBoardPiecesMaxLevel(board.boardPieces, board.boardHexes)
  const maximum = Math.min(
    HEXGRID_MAX_ALTITUDE,
    Math.max(
      Math.floor(top) + 1,
      hasSelection ? Math.floor(viewingLevel) + 1 : 0,
    ),
  )
  const levels = [
    ...getCycleableLevels(board.boardPieces, board.boardHexes),
    viewingLevel,
    maximum,
  ]
    .filter((level) => level >= 0 && level <= maximum)
    .filter((level, index, all) => all.indexOf(level) === index)
    .sort((a, b) => a - b)
  return { levels, maximum }
}

/** Whether the level control can show this level on this map. */
export function hasViewingLevel(
  board: PlacementBoard,
  level: number,
  isBirdsEye: boolean,
) {
  if (isBirdsEye) {
    return getBirdsEyeLevels(board, 0, false).levels.includes(level)
  }
  return (
    level <= getBoardPiecesMaxLevel(board.boardPieces, board.boardHexes) &&
    getCycleableLevels(board.boardPieces, board.boardHexes).includes(level)
  )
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
    if (evaluation.status === 'blocked') {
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
