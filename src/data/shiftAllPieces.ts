import type { BoardHexes, BoardPiece, HexMap } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { genBoardHexID } from '../utils/map-utils'
import { getTableHex } from './tableHex'
import { getObjectiveMarkerFootprint } from './objectiveMarkers'
import { piecesSoFar } from './pieces'
import { hangsOffMap } from './placement'

export type ShiftAllPiecesResult =
  | {
      ok: true
      boardPieces: BoardPiece[]
      objectiveMarkers: NonNullable<HexMap['objectiveMarkers']>
    }
  | { ok: false }

export function canShiftPieces(
  direction: number,
  boardPieces: BoardPiece[],
  boardHexes: BoardHexes,
  hexMap?: Pick<HexMap, 'shape'>,
) {
  const step = HEX_DIRECTIONS[direction]
  return boardPieces.every((boardPiece) => {
    const piece = piecesSoFar[boardPiece.inventoryID]
    if (!piece) return true
    return !hangsOffMap(
      boardHexes,
      {
        piece,
        coords: hexUtilsAdd(boardPiece.pieceCoords, step),
        rotation: boardPiece.rotation,
      },
      hexMap,
    )
  })
}

/**
 * Moves every piece and objective marker one hex in a direction, staying on
 * the map. If anything would leave the map's current hexes, nothing moves:
 * the map keeps its size and origin, so a shift and its opposite always
 * cancel out.
 */
export function shiftAllPieces(
  direction: number,
  boardPieces: BoardPiece[],
  boardHexes: BoardHexes,
  objectiveMarkers: HexMap['objectiveMarkers'] = [],
  hexMap?: Pick<HexMap, 'shape'>,
): ShiftAllPiecesResult {
  const step = HEX_DIRECTIONS[direction]
  const shiftedPieces = boardPieces.map((boardPiece) => ({
    ...boardPiece,
    pieceCoords: hexUtilsAdd(boardPiece.pieceCoords, step),
  }))
  const piecesLeaveMap = !canShiftPieces(
    direction,
    boardPieces,
    boardHexes,
    hexMap,
  )
  const shiftedMarkers = objectiveMarkers.map((marker) => ({
    ...marker,
    anchor: { ...marker.anchor, ...hexUtilsAdd(marker.anchor, step) },
  }))
  const markersLeaveMap = shiftedMarkers.some((marker) =>
    getObjectiveMarkerFootprint(marker).some(
      (hex) =>
        !(
          (hexMap && getTableHex(hexMap, boardHexes, hex)) ||
          boardHexes[genBoardHexID({ ...hex, altitude: 0 })]
        ),
    ),
  )
  if (piecesLeaveMap || markersLeaveMap) return { ok: false }
  return {
    ok: true,
    boardPieces: shiftedPieces,
    objectiveMarkers: shiftedMarkers,
  }
}
