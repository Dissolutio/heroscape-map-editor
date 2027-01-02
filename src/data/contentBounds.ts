import type { BoardPiece, CubeCoordinate } from '../types'
import {
  HEXGRID_HEX_APOTHEM,
  HEXGRID_HEX_HEIGHT,
  HEXGRID_HEX_RADIUS,
  HEXGRID_SPACING,
} from '../utils/constants'
import { cubeToPixel, hexUtilsCubeToOddR } from '../utils/hex-utils'
import { getPieceFootprintCells, hexesTouchingCell } from './hexGrid/pieceCells'
import { getPieceFeatureIds } from './hexGrid/pieceFeatures'
import { getLaurAddonFootprint } from './laurAddonFootprints'
import {
  getObjectiveMarkerFootprint,
  type ObjectiveMarker,
} from './objectiveMarkers'
import { piecesSoFar } from './pieces'
import getPieceTemplateCoords from './rotationTransforms'

export type ContentBounds =
  | { empty: true }
  | {
      empty: false
      rectangle: {
        originQ: number
        originR: number
        width: number
        length: number
      }
      world: {
        min: { x: number; y: number; z: number }
        max: { x: number; y: number; z: number }
        center: { x: number; y: number; z: number }
        size: { x: number; y: number; z: number }
      }
    }

export type ContentWorldBounds = {
  min: { x: number; y: number; z: number }
  max: { x: number; y: number; z: number }
}

const EMPTY_CONTENT_WORLD_BOUNDS: ContentWorldBounds = {
  min: {
    x: -HEXGRID_HEX_APOTHEM * HEXGRID_SPACING,
    y: -0.01,
    z: -HEXGRID_HEX_RADIUS * HEXGRID_SPACING,
  },
  max: {
    x: HEXGRID_HEX_APOTHEM * HEXGRID_SPACING,
    y: 0.01,
    z: HEXGRID_HEX_RADIUS * HEXGRID_SPACING,
  },
}

export function getContentWorldBounds(
  bounds: ContentBounds,
): ContentWorldBounds {
  return bounds.empty ? EMPTY_CONTENT_WORLD_BOUNDS : bounds.world
}

/**
 * A conservative envelope of the content's full hex footprints. Edge and node
 * cells contribute every touching hex; no existing table or padding is included.
 * Heights use registered piece and cell levels, not exact rendered mesh bounds.
 */
export function getContentBounds(
  boardPieces: readonly BoardPiece[],
  objectiveMarkers: readonly ObjectiveMarker[] = [],
): ContentBounds {
  let minCol = Infinity
  let maxCol = -Infinity
  let minRow = Infinity
  let maxRow = -Infinity
  let minX = Infinity
  let maxX = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  let minLevel = Infinity
  let maxLevel = -Infinity

  const includeHex = (hex: CubeCoordinate) => {
    const { x: col, y: row } = hexUtilsCubeToOddR(hex)
    const { x, y: z } = cubeToPixel(hex)
    minCol = Math.min(minCol, col)
    maxCol = Math.max(maxCol, col)
    minRow = Math.min(minRow, row)
    maxRow = Math.max(maxRow, row)
    minX = Math.min(minX, (x - HEXGRID_HEX_APOTHEM) * HEXGRID_SPACING)
    maxX = Math.max(maxX, (x + HEXGRID_HEX_APOTHEM) * HEXGRID_SPACING)
    minZ = Math.min(minZ, (z - HEXGRID_HEX_RADIUS) * HEXGRID_SPACING)
    maxZ = Math.max(maxZ, (z + HEXGRID_HEX_RADIUS) * HEXGRID_SPACING)
  }
  const includeLevels = (bottom: number, top: number) => {
    minLevel = Math.min(minLevel, bottom)
    maxLevel = Math.max(maxLevel, top)
  }

  for (const boardPiece of boardPieces) {
    const piece = piecesSoFar[boardPiece.inventoryID]
    if (!piece) {
      throw new Error(`Unknown piece: ${boardPiece.inventoryID}`)
    }
    for (const hex of getPieceTemplateCoords({
      clickedHex: boardPiece.pieceCoords,
      rotation: boardPiece.rotation,
      template: piece.template,
      isVsTile: false,
    })) {
      includeHex(hex)
    }
    includeLevels(boardPiece.altitude, boardPiece.altitude + piece.height)

    for (const cell of getPieceFootprintCells(boardPiece)) {
      for (const hex of cell.hexes) includeHex(hex)
      includeLevels(cell.bottom, cell.top)
    }
    const features = getPieceFeatureIds(boardPiece)
    for (const feature of features?.featureIds ?? []) {
      for (const hex of hexesTouchingCell(feature)) includeHex(hex)
    }
    const addon = getLaurAddonFootprint({
      inventoryID: boardPiece.inventoryID,
      anchor: boardPiece.pieceCoords,
      rotation: boardPiece.rotation,
      altitude: boardPiece.altitude,
    })
    if (addon) {
      for (const hex of [...addon.endHexes, ...addon.blockedHexes]) {
        includeHex(hex)
      }
    }
  }

  for (const marker of objectiveMarkers) {
    for (const hex of getObjectiveMarkerFootprint(marker)) includeHex(hex)
    includeLevels(marker.anchor.altitude, marker.anchor.altitude)
  }

  if (minCol === Infinity) return { empty: true }
  const min = { x: minX, y: minLevel * HEXGRID_HEX_HEIGHT, z: minZ }
  const max = { x: maxX, y: maxLevel * HEXGRID_HEX_HEIGHT, z: maxZ }
  return {
    empty: false,
    rectangle: {
      originQ: minCol,
      originR: minRow,
      width: maxCol - minCol + 1,
      length: maxRow - minRow + 1,
    },
    world: {
      min,
      max,
      center: {
        x: (min.x + max.x) / 2,
        y: (min.y + max.y) / 2,
        z: (min.z + max.z) / 2,
      },
      size: {
        x: max.x - min.x,
        y: max.y - min.y,
        z: max.z - min.z,
      },
    },
  }
}
