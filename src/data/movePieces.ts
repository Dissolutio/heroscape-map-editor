import {
  HexTerrain,
  type BoardHexes,
  type BoardPieces,
  type CubeCoordinate,
  type HexMap,
  type Piece,
} from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { genBoardHexID } from '../utils/map-utils'
import { getPieceCellDeclaration } from './hexGrid/pieceCells'
import type { HexEdgeId } from './hexGrid/edgesAndNodes'
import { addPiece } from './addPiece'
import { getUnsupportedPieceUIDs } from './unsupportedPieces'
import { piecesSoFar } from './pieces'
import { rebuildBoardStateFromPieces } from './rebuildBoardState'
import { removePiece } from './removePiece'
import { IDENTICAL_PIECE_MESSAGE } from './duplicatePieces'

export type MovePieceArgs = {
  uid: string
  newPieceCoords: CubeCoordinate
  newAltitude?: number
  newRotation?: number
  newEdgeId?: HexEdgeId
}

type MoveBoard = {
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  conflictedPieceUIDs: string[]
  hexMap?: Pick<HexMap, 'shape'>
}

export type MovedBoard = MoveBoard & {
  /** Valid only for these emitted pieces, the same follow flag and no markers. */
  canReuseConflicts: boolean
  unsupportedPieceUIDs: string[]
  /** The highest surface altitude of the pieces just placed. */
  highestSurfaceAltitude: number
}

// See docs/replay-equivalence.md. Even a retained empty table hex can
// change castle clearance. For ordinary land, all owned writes are above
// level zero and clearing a table cap cannot affect displacement.
function canReuseMoveConflicts(
  seed: BoardHexes,
  input: BoardPieces,
  emitted: BoardPieces,
) {
  if (input.length !== emitted.length) return false
  let hasTable = false
  for (const id of Object.keys(seed)) {
    const hex = seed[id]
    if (hex.boardPieceUID) continue
    if (
      hex.terrain !== HexTerrain.empty ||
      hex.altitude !== 0 ||
      hex.inventoryID !== '' ||
      hex.pieceID !== '' ||
      hex.id !== id ||
      genBoardHexID(hex) !== id
    )
      return false
    hasTable = true
  }

  return input.every((piece, index) => {
    const placed = emitted[index]
    // Non-VirtualScape placement preserves the coordinate object. Any
    // normalization, dropped piece or pose change must take the fallback.
    if (
      piece.uid !== placed.uid ||
      piece.inventoryID !== placed.inventoryID ||
      piece.altitude !== placed.altitude ||
      piece.rotation !== placed.rotation ||
      piece.pieceCoords !== placed.pieceCoords
    )
      return false
    if (!hasTable) return true
    const definition = piecesSoFar[piece.inventoryID]
    return (
      piece.altitude >= 0 &&
      !definition.isObstaclePiece &&
      !getPieceCellDeclaration(piece.inventoryID) &&
      (isSolidTerrainHex(definition.terrain) ||
        isFluidTerrainHex(definition.terrain))
    )
  })
}

/**
 * Moves one or more placed pieces at once (the store's movePiece and
 * movePieces). Every moving piece is lifted off the board first, so moving
 * pieces never collide with each other's old spots; pieces they displaced
 * before are put back; then the movers are placed again, lowest new
 * altitude first (ties in the order given), permissively like painting, so
 * a mover may still displace a piece that stays.
 *
 * Returns null, touching nothing, when no move names a known piece. A uid
 * given twice moves by its first entry. `addPiece` and `removePiece` edit
 * their own working board copies; the input board remains unchanged.
 */
export function applyPieceMoves(
  board: MoveBoard,
  moves: MovePieceArgs[],
  glyphsFollowLand = true,
): MovedBoard | null {
  // 1. Resolve every move against the starting board
  const resolved: {
    order: number
    uid: string
    piece: Piece
    coords: CubeCoordinate
    altitude: number
    rotation: number
  }[] = []
  for (const [order, move] of moves.entries()) {
    if (resolved.some((m) => m.uid === move.uid)) continue
    const boardPiece = board.boardPieces.find((bp) => bp.uid === move.uid)
    const piece = boardPiece && piecesSoFar[boardPiece.inventoryID]
    if (!boardPiece || !piece) continue
    resolved.push({
      order,
      uid: move.uid,
      piece,
      coords: move.newPieceCoords,
      altitude: move.newAltitude ?? boardPiece.altitude,
      rotation: move.newRotation ?? boardPiece.rotation,
    })
  }
  if (!resolved.length) return null
  const movingUIDs = new Set(resolved.map((m) => m.uid))

  // 2. Remove every moving piece, clearing its hex ownership
  let workingHexes = board.boardHexes
  let workingPieces = board.boardPieces
  for (const { uid } of resolved) {
    const removed = removePiece({
      uid,
      boardHexes: workingHexes,
      boardPieces: workingPieces,
    })
    workingHexes = removed.newBoardHexes
    workingPieces = removed.newBoardPieces
  }

  // 3. Restore hexes for every previously-conflicted piece that stays.
  //    When a mover overwrote another's hexes, those hexes carried the
  //    mover's UID (or are gone after step 2). Remove each conflicted piece
  //    from boardPieces then re-add it so its hex entries are fresh.
  for (const conflictedUID of board.conflictedPieceUIDs) {
    if (movingUIDs.has(conflictedUID)) continue
    const conflictedBP = workingPieces.find((bp) => bp.uid === conflictedUID)
    if (!conflictedBP) continue
    const conflictedPiece = piecesSoFar[conflictedBP.inventoryID]
    if (!conflictedPiece) continue
    const removed = removePiece({
      uid: conflictedUID,
      boardHexes: workingHexes,
      boardPieces: workingPieces,
    })
    const added = addPiece({
      piece: conflictedPiece,
      boardHexes: removed.newBoardHexes,
      boardPieces: removed.newBoardPieces,
      hexMap: board.hexMap,
      pieceCoords: conflictedBP.pieceCoords,
      placementAltitude: conflictedBP.altitude,
      rotation: conflictedBP.rotation,
      isVsTile: false,
      uid: conflictedUID,
      permissive: true,
      allowDuplicate: true,
    })
    workingHexes = added.newBoardHexes
    workingPieces = added.newBoardPieces
  }

  // 4. Place the movers again, lowest new altitude first
  const placingOrder = [...resolved].sort(
    (a, b) => a.altitude - b.altitude || a.order - b.order,
  )
  let highestSurfaceAltitude = Number.NEGATIVE_INFINITY
  for (const move of placingOrder) {
    const placed = addPiece({
      piece: move.piece,
      boardHexes: workingHexes,
      boardPieces: workingPieces,
      hexMap: board.hexMap,
      pieceCoords: move.coords,
      placementAltitude: move.altitude,
      rotation: move.rotation,
      isVsTile: false,
      uid: move.uid,
      permissive: true,
      allowUnsupportedGlyph: false,
      allowDuplicate: false,
    })
    if (placed.error?.message === IDENTICAL_PIECE_MESSAGE) return null
    if (
      placed.error &&
      (move.piece.terrain === HexTerrain.glyphPower ||
        move.piece.terrain === HexTerrain.glyphTreasure)
    ) {
      return null
    }
    workingHexes = placed.newBoardHexes
    workingPieces = placed.newBoardPieces
    highestSurfaceAltitude = Math.max(
      highestSurfaceAltitude,
      placed.surfaceAltitude,
    )
  }

  const finalPiecesByUID = new Map(
    workingPieces.map((piece) => [piece.uid, piece]),
  )
  const orderedPieces = board.boardPieces.flatMap((piece) => {
    const updatedPiece = finalPiecesByUID.get(piece.uid)
    return updatedPiece ? [updatedPiece] : []
  })
  const rebuilt = rebuildBoardStateFromPieces(
    orderedPieces,
    board.boardHexes,
    glyphsFollowLand,
  )

  return {
    boardHexes: rebuilt.boardHexes,
    boardPieces: rebuilt.boardPieces,
    conflictedPieceUIDs: rebuilt.conflictedPieceUIDs,
    canReuseConflicts: canReuseMoveConflicts(
      board.boardHexes,
      orderedPieces,
      rebuilt.boardPieces,
    ),
    hexMap: board.hexMap,
    unsupportedPieceUIDs: getUnsupportedPieceUIDs({
      boardPieces: rebuilt.boardPieces,
      boardHexes: rebuilt.boardHexes,
      hexMap: board.hexMap,
    }),
    highestSurfaceAltitude,
  }
}
