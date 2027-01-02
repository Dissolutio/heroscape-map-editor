import type { BoardPiece } from '../types'
import { applyPieceMoves, type MovePieceArgs } from './movePieces'
import { piecesSoFar } from './pieces'
import { evaluatePlacement, type PlacementBoard } from './placement'
import { getPieceDisplayedLevel } from './placementLevels'
import { includeSeatedMoves } from './seatedObstacles'
import { computeConflictedPieceUIDs } from './rebuildBoardState'

export type DropFix = { moves: MovePieceArgs[]; level: number }

/**
 * The simplest fix for a piece with nothing under it: straight down to the first
 * level where it is supported and fits. Null when there is no such level, when it
 * would cause a problem for another piece, or when the piece is in conflict.
 */
export function getDropFix(
  board: PlacementBoard & { conflictedPieceUIDs: string[] },
  boardPiece: BoardPiece,
  unsupportedPieceUIDs: readonly string[],
  glyphsFollowLand = true,
): DropFix | null {
  const { uid } = boardPiece
  const piece = piecesSoFar[boardPiece.inventoryID]
  if (
    !piece ||
    !unsupportedPieceUIDs.includes(uid) ||
    board.conflictedPieceUIDs.includes(uid)
  )
    return null
  // Each try replays the board, so skip the levels with nothing near them.
  const levels = new Set([0])
  for (const hex of Object.values(board.boardHexes)) {
    if (hex.boardPieceUID === uid) continue
    const level = Math.floor(hex.altitude)
    levels
      .add(level - 1)
      .add(level)
      .add(level + 1)
  }
  for (
    let altitude = Math.ceil(boardPiece.altitude) - 1;
    altitude >= 0;
    altitude -= 1
  ) {
    if (!levels.has(altitude)) continue
    const { status } = evaluatePlacement(
      board,
      {
        piece,
        coords: boardPiece.pieceCoords,
        altitude,
        rotation: boardPiece.rotation,
        rule: 'default',
      },
      { ignoreUID: uid, checkHeightBounds: true },
    )
    if (status !== 'ok') continue
    const moves = includeSeatedMoves(
      [{ uid, newPieceCoords: boardPiece.pieceCoords, newAltitude: altitude }],
      board.boardHexes,
      board.boardPieces,
      board.setsUsed,
    )
    const moved = applyPieceMoves(board, moves, glyphsFollowLand)
    const after = moved?.boardPieces.find((item) => item.uid === uid)
    if (!moved || after?.altitude !== altitude) continue
    const conflicted = moved.canReuseConflicts
      ? moved.conflictedPieceUIDs
      : computeConflictedPieceUIDs(moved.boardPieces, glyphsFollowLand)
    const unsupported = moved.unsupportedPieceUIDs
    if (
      unsupported.includes(uid) ||
      unsupported.some((other) => !unsupportedPieceUIDs.includes(other)) ||
      conflicted.some((other) => !board.conflictedPieceUIDs.includes(other))
    )
      continue
    return {
      moves,
      level: getPieceDisplayedLevel(piece, after, {
        ...moved,
        hexMap: board.hexMap,
      }),
    }
  }
  return null
}
