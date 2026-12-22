import type { BoardHex, Piece } from '../types'
import { Pieces } from '../types'
import { addPiece } from './addPiece'
import { computeConflictedPieceUIDs } from './rebuildBoardState'
import { getUnsupportedPieceUIDs } from './unsupportedPieces'
import { getPieceSupport } from './pieceSupport'
import { evaluateLaurAddonConflicts } from './laurAddonConflicts'
import { isLaurAddonSupported } from './laurAddonSupport'
import { getPortAddon, isPortAddonPieceID } from './portPieces'
import {
  evaluateShipWallSupport,
  getShipWallSupportReasons,
} from './shipWallSupport'
import {
  type PlacementEvaluation,
  type ResolvedPlacement,
  type PlacementResolution,
  type PlacementPolicy,
  evaluatePlacementPlan,
  resolvePlacementPlan,
} from './placement'
import type { PlacementBoard } from './placement'

export type PlacementPreviewState = {
  resolution: PlacementResolution
  evaluation: PlacementEvaluation
  unsupported: boolean
  automaticBases?: ResolvedPlacement[]
}

export function getPlacementPreviewState(
  piece: Piece,
  pointerHex: BoardHex,
  rotation: number,
  board: PlacementBoard,
  worldPoint?: { x: number; z: number },
  glyphsFollowLand = true,
  policy?: PlacementPolicy,
): PlacementPreviewState {
  const plan = resolvePlacementPlan(piece, pointerHex, rotation, board, {
    deferOffMapCheck: true,
    worldPoint,
    policy,
  })
  const { resolution } = plan
  const evaluation = evaluatePlacementPlan(board, plan, { glyphsFollowLand })
  let unsupported = false
  if (policy?.mode === 'exact' && !('blocked' in resolution)) {
    let simulated = board
    for (const [index, target] of [
      ...(plan.automaticBases ?? []),
      resolution,
    ].entries()) {
      const placed = addPiece({
        piece: target.piece,
        pieceCoords: target.coords,
        placementAltitude: target.altitude,
        rotation: target.rotation,
        boardHexes: simulated.boardHexes,
        boardPieces: simulated.boardPieces,
        uid: `exact-preview-${index}`,
        isVsTile: false,
        permissive: true,
        allowUnsupportedGlyph: false,
        allowDuplicate: false,
        glyphsFollowLand,
      })
      simulated = {
        ...simulated,
        boardHexes: placed.newBoardHexes,
        boardPieces: placed.newBoardPieces,
      }
    }
    const uid = `exact-preview-${plan.automaticBases?.length ?? 0}`
    const placed = simulated.boardPieces.find((bp) => bp.uid === uid)
    unsupported =
      getUnsupportedPieceUIDs(simulated).includes(uid) ||
      Boolean(
        piece.isObstaclePiece &&
          placed &&
          !getPieceSupport(simulated, placed).supported,
      )
    if (
      unsupported &&
      evaluation.status === 'conflict' &&
      evaluation.reason?.includes('support') &&
      !computeConflictedPieceUIDs(
        simulated.boardPieces,
        glyphsFollowLand,
      ).includes(uid)
    ) {
      evaluation.status = 'ok'
    }
  }
  if (isPortAddonPieceID(piece.id) && !('blocked' in resolution)) {
    const previewPiece = {
      uid: 'placement-preview-laur-addon',
      inventoryID: piece.id,
      altitude: resolution.altitude,
      rotation: resolution.rotation,
      pieceCoords: resolution.coords,
    }
    unsupported = isLaurAddonSupported(board, previewPiece) === 'unsupported'
    const conflicted = evaluateLaurAddonConflicts(
      [...board.boardPieces, previewPiece],
      board.boardHexes,
    ).includes(previewPiece.uid)
    if (conflicted && evaluation.status !== 'blocked') {
      evaluation.status = 'conflict'
      evaluation.reason = 'Conflicts with a Laur add-on'
    }
    if (unsupported) {
      const supportReason =
        getPortAddon(piece.id)?.family === 'void'
          ? 'Missing required pylon ports'
          : 'Missing required Laur pillar ports'
      evaluation.reason = evaluation.reason
        ? `${evaluation.reason}; ${supportReason}`
        : supportReason
    }
  }
  if (piece.id === Pieces.shipWall && !('blocked' in resolution)) {
    // Ship Walls may be placed anywhere; this only flags them amber.
    const support = evaluateShipWallSupport(
      {
        altitude: resolution.altitude,
        rotation: resolution.rotation,
        pieceCoords: resolution.coords,
      },
      board.boardHexes,
      board.boardPieces,
    )
    unsupported = !support.supported
    if (unsupported) {
      const supportReason = getShipWallSupportReasons(support).join('; ')
      evaluation.reason = evaluation.reason
        ? `${evaluation.reason}; ${supportReason}`
        : supportReason
    }
  }
  return {
    resolution,
    evaluation,
    unsupported,
    ...(plan.automaticBases ? { automaticBases: plan.automaticBases } : {}),
  }
}
