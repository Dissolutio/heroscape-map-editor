import type { BoardHexes, BoardPieces, CubeCoordinate, Piece } from '../types'
import { getShipDeckHexIDs } from '../data/shipDeck'
import getPieceTemplateCoords from '../data/rotationTransforms'
import {
  getLandAltitudeIncrement,
  isSettledOnFluid,
} from '../utils/board-utils'
import { genBoardHexID } from '../utils/map-utils'

export function getLandPieceGhostAltitudeIncrement({
  pieceTerrain,
  placementAltitude,
  underHexes,
  isShipDeckUnder,
}: {
  pieceTerrain: string
  placementAltitude: number
  underHexes: Parameters<typeof isSettledOnFluid>[0]
  isShipDeckUnder: boolean
}) {
  return getLandAltitudeIncrement(
    pieceTerrain,
    isSettledOnFluid(underHexes) && !isShipDeckUnder,
    placementAltitude,
  )
}

export function getLandPieceGhostSupport({
  boardHexes,
  boardPieces,
  piece,
  pieceCoords,
  altitude,
  rotation,
}: {
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  piece: Piece
  pieceCoords: CubeCoordinate
  altitude: number
  rotation: number
}) {
  const footprint = getPieceTemplateCoords({
    clickedHex: pieceCoords,
    rotation,
    template: piece.template,
    isVsTile: false,
  })
  const underHexIDs = footprint.map((coords) =>
    genBoardHexID({ ...coords, altitude }),
  )
  const shipDeckHexIDs = getShipDeckHexIDs(boardPieces)

  return {
    footprintCoords: footprint,
    underHexes: underHexIDs.map((id) => boardHexes[id]),
    isShipDeckUnder: underHexIDs.some((id) => shipDeckHexIDs.has(id)),
  }
}
