import { HexTerrain, type MapState } from '../types'
import { normalizeBoardPieces } from '../utils/map-utils'
import { addPiece } from './addPiece'
import { piecesSoFar } from './pieces'
import { getIsBelowTable } from './hexGrid/pieceCells'
import { evaluateLaurAddonConflicts } from './laurAddonConflicts'
import { getPieceIdentityKey } from './duplicatePieces'
import type { ObjectiveMarker } from './objectiveMarkers'
import { getOverlayCellConflicts } from './overlayCellConflicts'

/** Just the list of conflicted piece uids from a full replay. */
export function computeConflictedPieceUIDs(
  boardPieces: MapState['boardPieces'],
  glyphsFollowLand = true,
  objectiveMarkers: readonly ObjectiveMarker[] = [],
) {
  const { conflictedPieceUIDs } = rebuildBoardStateFromPieces(
    boardPieces,
    {},
    glyphsFollowLand,
    objectiveMarkers,
  )
  return conflictedPieceUIDs
}

/**
 * Replay `boardPieces`, in array order, onto an empty board using permissive
 * placement (the same mode the app paints and loads with), and report which
 * pieces ended up in conflict.
 *
 * Rules this encodes, which the tests in src/__tests__/replay-conflicts.test.ts
 * pin down:
 *  - A hex has one owner, so a later piece takes over a contested hex and both
 *    it and the piece it displaced are reported as conflicted.
 *  - Pieces whose inventoryID is not registered are skipped (and therefore
 *    absent from the returned boardPieces).
 *  - A rope ladder that reaches below the table conflicts on its own: the
 *    table is not a piece.
 *  - Laur add-on edges and verified footprints also contribute conflicts.
 *
 * (Moved verbatim out of store/map-slice.ts so it can be tested without
 * constructing the zustand store.)
 */
export function rebuildBoardStateFromPieces(
  boardPieces: MapState['boardPieces'],
  initialBoardHexes: MapState['boardHexes'] = {},
  glyphsFollowLand = true,
  objectiveMarkers: readonly ObjectiveMarker[] = [],
) {
  const conflicts = new Set<string>()
  let workingHexes: MapState['boardHexes'] = Object.fromEntries(
    Object.entries(initialBoardHexes)
      .filter(([, hex]) => !hex.boardPieceUID)
      .map(([id, hex]) => [
        id,
        hex.terrain === HexTerrain.empty ? { ...hex, isCap: true } : hex,
      ]),
  )
  let workingPieces: MapState['boardPieces'] = []
  const firstPieceByIdentity = new Map<string, string>()

  for (const boardPiece of normalizeBoardPieces(boardPieces)) {
    const piece = piecesSoFar[boardPiece.inventoryID]
    if (!piece) continue
    const identity = getPieceIdentityKey(boardPiece)
    const earlierUID = firstPieceByIdentity.get(identity)
    if (earlierUID) {
      conflicts.add(earlierUID)
      conflicts.add(boardPiece.uid)
    } else {
      firstPieceByIdentity.set(identity, boardPiece.uid)
    }

    const result = addPiece({
      piece,
      boardHexes: workingHexes,
      boardPieces: workingPieces,
      pieceCoords: boardPiece.pieceCoords,
      placementAltitude: boardPiece.altitude,
      rotation: boardPiece.rotation,
      isVsTile: false,
      uid: boardPiece.uid,
      permissive: true,
      allowDuplicate: true,
      glyphsFollowLand,
    })

    workingHexes = result.newBoardHexes
    workingPieces = result.newBoardPieces
    for (const displacedUID of result.displacedUIDs ?? []) {
      conflicts.add(displacedUID)
      conflicts.add(boardPiece.uid)
    }
    if (getIsBelowTable(boardPiece)) conflicts.add(boardPiece.uid)
  }

  for (const uid of evaluateLaurAddonConflicts(workingPieces, workingHexes)) {
    conflicts.add(uid)
  }
  for (const uid of getOverlayCellConflicts({
    boardPieces: workingPieces,
    boardHexes: workingHexes,
    objectiveMarkers,
    followLand: glyphsFollowLand,
  })) {
    conflicts.add(uid)
  }

  return {
    boardHexes: workingHexes,
    boardPieces: workingPieces,
    conflictedPieceUIDs: [...conflicts],
  }
}
