import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkerConstants'
import type { BoardPiece, CubeCoordinate, HexMap } from '../types'

export type AddedPiece = {
  uid: string
  id: string
  hex: CubeCoordinate & { altitude: number }
}

type Board = {
  boardPieces: readonly BoardPiece[]
  hexMap: Pick<HexMap, 'id' | 'objectiveMarkers'>
}

/**
 * The pieces and markers that only the second board has. Nothing if it also
 * lacks some of the first: then pieces were converted, not added.
 */
export function getAddedPieces(before: Board, after: Board): AddedPiece[] {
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
