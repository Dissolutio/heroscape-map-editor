import type { BoardHex, BoardPiece, CubeCoordinate, Piece } from '../types'
import { HexTerrain, Pieces } from '../types'
import { genBoardHexID } from '../utils/map-utils'
import { getFortressBannerBattlement } from './fortressBanner'
import { getTableHex } from './tableHex'
import type { HexEdgeId } from './hexGrid/edgesAndNodes'
import { getPieceEdgeAnchor, getPieceEdgeId } from './hexGrid/pieceFeatures'
import { applyPieceMoves, type MovePieceArgs } from './movePieces'
import { GLYPH_SURFACE_MESSAGE } from './overlayCellConflicts'
import { piecesSoFar } from './pieces'
import {
  type PlacementBlockedReason,
  type PlacementBoard,
  type ResolvedPlacement,
  evaluatePlacement,
  hangsOffMap,
  isPlacementBlocked,
  resolvePlacement,
} from './placement'

function getTargetHex(
  board: PlacementBoard,
  coords: MovePieceArgs['newPieceCoords'],
  altitude: number,
  movingUIDs: Set<string>,
): BoardHex | undefined {
  for (
    let candidateAltitude = altitude;
    candidateAltitude >= 0;
    candidateAltitude -= 0.5
  ) {
    const hex =
      board.boardHexes[
        genBoardHexID({ ...coords, altitude: candidateAltitude })
      ] ??
      (candidateAltitude === 0 && board.hexMap
        ? getTableHex(board.hexMap, board.boardHexes, coords)
        : undefined)
    if (!hex) continue
    if (!movingUIDs.has(hex.boardPieceUID ?? '')) return hex
  }
}

function getResolverTarget(
  piece: Piece,
  coords: CubeCoordinate,
  rotation: number,
  edgeId?: HexEdgeId,
) {
  if (
    piece.id !== Pieces.battlement &&
    piece.id !== Pieces.roadWall &&
    piece.terrain !== HexTerrain.ropeLadder
  ) {
    return { coords, altitudeOffset: 1 }
  }

  const resolvedEdgeId =
    edgeId ??
    getPieceEdgeId({
      inventoryID: piece.id,
      pieceCoords: coords,
      rotation,
    }) ??
    undefined
  const supportCoords =
    getPieceEdgeAnchor({
      inventoryID: piece.id,
      pieceCoords: coords,
      rotation,
    }) ?? coords
  return {
    coords: supportCoords,
    altitudeOffset: 1,
    edgeId: resolvedEdgeId,
  }
}

/**
 * A banner clips onto a battlement, not onto land, so it needs one where the
 * moving pieces will be, and no banner that stays may be on it.
 */
function getBannerBlockedReason(
  banner: BoardPiece,
  movedPieces: readonly BoardPiece[],
  movingUIDs: Set<string>,
): PlacementBlockedReason | undefined {
  const battlement = getFortressBannerBattlement(banner, movedPieces)
  if (!battlement) return 'notOnFortressBannerBattlement'
  const hasOtherBanner = movedPieces.some(
    (other) =>
      !movingUIDs.has(other.uid) &&
      getFortressBannerBattlement(other, [battlement]),
  )
  if (hasOtherBanner) return 'fortressBannerAlreadyPlaced'
}

export function getGroupRotationBlockedReason(
  board: PlacementBoard,
  selectedPieces: readonly BoardPiece[],
  moves: readonly MovePieceArgs[],
): PlacementBlockedReason | undefined {
  const movingUIDs = new Set(selectedPieces.map((piece) => piece.uid))
  const ignoredUIDs = [...movingUIDs]
  const movesByUID = new Map(moves.map((move) => [move.uid, move]))
  const movedPieces = board.boardPieces.map((piece) => {
    const move = movesByUID.get(piece.uid)
    return move
      ? {
          ...piece,
          pieceCoords: move.newPieceCoords,
          rotation: move.newRotation ?? piece.rotation,
          altitude: move.newAltitude ?? piece.altitude,
        }
      : piece
  })
  // Rebuilds the whole board, so at most once per rotation.
  let moveApplies: boolean | undefined
  const doesMoveApply = () => {
    moveApplies ??= Boolean(
      applyPieceMoves({ ...board, conflictedPieceUIDs: [] }, [...moves]),
    )
    return moveApplies
  }

  for (const move of moves) {
    const boardPiece = selectedPieces.find((piece) => piece.uid === move.uid)
    if (!boardPiece) {
      throw new Error(`Rotation move ${move.uid} is not in the selected pieces`)
    }
    const piece = piecesSoFar[boardPiece.inventoryID]
    if (!piece) {
      throw new Error(`Missing piece definition for ${boardPiece.inventoryID}`)
    }

    const rotation = move.newRotation ?? boardPiece.rotation
    const altitude = move.newAltitude ?? boardPiece.altitude
    let rule: ResolvedPlacement['rule'] = 'fortressBanner'
    if (piece.id === Pieces.fortressBanner) {
      const blocked = getBannerBlockedReason(
        { ...boardPiece, pieceCoords: move.newPieceCoords, rotation, altitude },
        movedPieces,
        movingUIDs,
      )
      if (blocked) return blocked
    } else {
      const resolverTarget = getResolverTarget(
        piece,
        move.newPieceCoords,
        rotation,
        move.newEdgeId,
      )
      const targetHex = getTargetHex(
        board,
        resolverTarget.coords,
        altitude + resolverTarget.altitudeOffset,
        movingUIDs,
      )
      if (!targetHex) return 'offMap'
      const resolved = resolvePlacement(piece, targetHex, rotation, board, {
        ignoreUID: ignoredUIDs,
        deferOffMapCheck: true,
        edgeId: resolverTarget.edgeId,
      })
      if (isPlacementBlocked(resolved)) return resolved.blocked
      rule = resolved.rule
    }
    const resolution: ResolvedPlacement = {
      piece,
      coords: move.newPieceCoords,
      altitude,
      rotation,
      rule,
    }
    if (hangsOffMap(board.boardHexes, resolution, board.hexMap)) {
      return 'offMap'
    }

    const evaluation = evaluatePlacement(board, resolution, {
      ignoreUID: ignoredUIDs,
      checkHeightBounds: true,
    })
    if (evaluation.status === 'blocked') {
      // A glyph's land can be moving with it: ask the move itself.
      if (evaluation.reason === GLYPH_SURFACE_MESSAGE && doesMoveApply()) {
        continue
      }
      if (!evaluation.reason) {
        throw new Error(`Blocked rotation for ${move.uid} has no reason`)
      }
      return evaluation.reason as PlacementBlockedReason
    }
  }
}
