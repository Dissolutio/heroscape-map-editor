import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import type { BoardPiece } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import {
  HEXGRID_HEXCAP_FLUID_HEIGHT,
  HEXGRID_HEXCAP_HEIGHT,
  HEXGRID_HEX_HEIGHT,
} from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'

export function getUnsupportedMarkerHexes(
  piece: BoardPiece,
  surfaceAltitudeByUID: ReadonlyMap<string, number>,
) {
  const definition = piecesSoFar[piece.inventoryID]
  if (!definition) return []
  const isLand =
    isSolidTerrainHex(definition.terrain) ||
    isFluidTerrainHex(definition.terrain)
  const altitude = isLand
    ? (surfaceAltitudeByUID.get(piece.uid) ?? piece.altitude + 1)
    : piece.altitude + 1
  const coords = isLand
    ? getPieceTemplateCoords({
        clickedHex: piece.pieceCoords,
        rotation: piece.rotation,
        template: definition.template,
        isVsTile: false,
      })
    : [piece.pieceCoords]
  return coords.map((hex) => ({
    ...hex,
    altitude,
    y:
      (isLand ? altitude : piece.altitude) * HEXGRID_HEX_HEIGHT -
      (isFluidTerrainHex(definition.terrain) ? HEXGRID_HEXCAP_FLUID_HEIGHT : 0),
  }))
}

export function markerWorldPoint(
  hex: ReturnType<typeof getUnsupportedMarkerHexes>[number],
) {
  const { x, z } = getBoardHex3DCoords(hex)
  return { x, y: hex.y + HEXGRID_HEXCAP_HEIGHT / 2 + 0.01, z }
}
