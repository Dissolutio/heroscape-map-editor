import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkerConstants'
import type { BoardPiece, CubeCoordinate, HexMap } from '../types'

export type RestoredPiece = {
  uid: string
  id: string
  hex: CubeCoordinate & { altitude: number }
}

type Board = {
  boardPieces: readonly BoardPiece[]
  hexMap: Pick<HexMap, 'id' | 'objectiveMarkers'>
}

/**
 * What an undo brought back. Nothing if it also took something away, because
 * then it undid a change of piece or of map, not a deletion.
 */
export function getRestoredPieces(
  before: Board,
  after: Board,
): RestoredPiece[] {
  if (before.hexMap.id !== after.hexMap.id) return []
  const uids = ({ boardPieces, hexMap }: Board) =>
    new Set(
      [...boardPieces, ...(hexMap.objectiveMarkers ?? [])].map(
        ({ uid }) => uid,
      ),
    )
  const had = uids(before)
  const has = uids(after)
  if ([...had].some((uid) => !has.has(uid))) return []
  return [
    ...after.boardPieces.map((piece) => ({
      uid: piece.uid,
      id: piece.inventoryID,
      hex: { ...piece.pieceCoords, altitude: piece.altitude },
    })),
    ...(after.hexMap.objectiveMarkers ?? []).map((marker) => ({
      uid: marker.uid,
      id: OBJECTIVE_MARKER_PEN_MODE,
      hex: marker.anchor,
    })),
  ].filter(({ uid }) => !had.has(uid))
}
