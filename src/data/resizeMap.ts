import type { BoardPiece, BoardPieces, HexMap } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { genBoardHexID } from '../utils/map-utils'
import { mapTableHexes } from './fitMapToPieces'
import {
  type ObjectiveMarker,
  getObjectiveMarkerFootprint,
} from './objectiveMarkers'
import { piecesSoFar } from './pieces'
import getPieceTemplateCoords from './rotationTransforms'

export type MapDimension = 'length' | 'width'

export function getResizeMapOffset(
  hexMap: HexMap,
  delta: 1 | -1,
): { q: number; r: number } {
  if (hexMap.shape !== 'hexagon') return { q: 0, r: 0 }
  const firstDirection = delta === 1 ? 0 : 3
  const secondDirection = delta === 1 ? 1 : 4
  const firstShift = HEX_DIRECTIONS[firstDirection]
  const secondShift = HEX_DIRECTIONS[secondDirection]
  return {
    q: firstShift.q + secondShift.q,
    r: firstShift.r + secondShift.r,
  }
}

export function resizeMap(
  hexMap: HexMap,
  boardPieces: BoardPieces,
  dimension: MapDimension,
  delta: 1 | -1,
): {
  hexMap: HexMap
  boardPieces: BoardPieces
} {
  const resizedHexMap = {
    ...hexMap,
    [dimension]: hexMap[dimension] + delta,
    ...(hexMap.shape === 'hexagon'
      ? {
          length: hexMap.length + delta,
          width: hexMap.width + delta,
        }
      : {}),
  }

  if (hexMap.shape !== 'hexagon') {
    return { hexMap: resizedHexMap, boardPieces }
  }

  const offset = getResizeMapOffset(hexMap, delta)
  const shiftedPieces: BoardPieces = boardPieces.map(
    (boardPiece: BoardPiece) => {
      return {
        ...boardPiece,
        pieceCoords: hexUtilsAdd(boardPiece.pieceCoords, {
          ...offset,
          s: -offset.q - offset.r,
        }),
      }
    },
  )
  const shiftedObjectiveMarkers = hexMap.objectiveMarkers?.map((marker) => ({
    ...marker,
    anchor: {
      ...hexUtilsAdd(marker.anchor, {
        ...offset,
        s: -offset.q - offset.r,
      }),
      altitude: marker.anchor.altitude,
    },
  }))

  return {
    hexMap: {
      ...resizedHexMap,
      ...(shiftedObjectiveMarkers
        ? { objectiveMarkers: shiftedObjectiveMarkers }
        : {}),
    },
    boardPieces: shiftedPieces,
  }
}

export function canShrinkMapWithoutDroppingPieces(
  hexMap: HexMap,
  boardPieces: BoardPieces,
  dimension: MapDimension,
) {
  if (hexMap[dimension] <= 1) return false

  const resized = resizeMap(hexMap, boardPieces, dimension, -1)
  const tableHexes = mapTableHexes(resized.hexMap)
  const piecesFit = resized.boardPieces.every((boardPiece) => {
    const piece = piecesSoFar[boardPiece.inventoryID]
    if (!piece) return true

    return getPieceTemplateCoords({
      clickedHex: boardPiece.pieceCoords,
      rotation: boardPiece.rotation,
      template: piece.template,
      isVsTile: false,
    }).every((coords) =>
      tableHexes.has(genBoardHexID({ ...coords, altitude: 0 })),
    )
  })
  if (!piecesFit) return false

  return (resized.hexMap.objectiveMarkers ?? []).every((marker) =>
    objectiveMarkerFitsOnMap(marker, tableHexes),
  )
}

function objectiveMarkerFitsOnMap(
  marker: ObjectiveMarker,
  tableHexes: ReadonlySet<string>,
) {
  return getObjectiveMarkerFootprint(marker).every((coords) =>
    tableHexes.has(genBoardHexID({ ...coords, altitude: 0 })),
  )
}
