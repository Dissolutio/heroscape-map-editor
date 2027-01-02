import {
  type ReportConflict,
  intersectConflictContact,
} from './conflictContact'
import type {
  BoardHex,
  BoardHexes,
  BoardPieces,
  CubeCoordinate,
} from '../types'
import { HexTerrain } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import getPieceTemplateCoords from './rotationTransforms'
import { openBaseHexTemplates } from './vertical-obstruction-templates'
import type { ObjectiveMarker } from './objectiveMarkers'
import { getObjectiveMarkerFootprint } from './objectiveMarkers'
import {
  type FilledCell,
  findCenterCellConflicts,
  getPieceFootprintCells,
} from './hexGrid/pieceCells'
import { piecesSoFar } from './pieces'

type CenterOverlay = {
  uid: string
  cells: FilledCell[]
}

export const GLYPH_SURFACE_MESSAGE =
  'Glyphs need land or a Marvel Ruin floor right below them'

function isGlyph(inventoryID: string) {
  const terrain = piecesSoFar[inventoryID]?.terrain
  return (
    terrain === HexTerrain.glyphPower || terrain === HexTerrain.glyphTreasure
  )
}

function isStartZone(inventoryID: string) {
  return piecesSoFar[inventoryID]?.terrain === HexTerrain.startZone
}

function isOverlay(inventoryID: string) {
  return isGlyph(inventoryID) || isStartZone(inventoryID)
}

function markerCells(marker: ObjectiveMarker): FilledCell[] {
  return getObjectiveMarkerFootprint(marker).map((coords) => ({
    cell: `hex:${coords.q},${coords.r},${coords.s}`,
    bottom: marker.anchor.altitude,
    top: marker.anchor.altitude + 1,
    hexes: [coords],
  }))
}

const overlaps = (first: FilledCell, second: FilledCell) =>
  first.cell === second.cell &&
  first.bottom < second.top &&
  second.bottom < first.top

export function isOverlaySurface(
  hex: BoardHex | undefined,
  coords: CubeCoordinate,
  altitude: number,
  boardPieces: BoardPieces,
  allowObstacle = false,
) {
  if (!hex) return false
  if (
    hex.altitude === altitude &&
    hex.isCap === true &&
    (isSolidTerrainHex(hex.terrain) || isFluidTerrainHex(hex.terrain))
  ) {
    return true
  }
  if (
    allowObstacle &&
    hex.altitude === altitude &&
    (hex.isObstacleOrigin || hex.isObstacleAuxiliary) &&
    piecesSoFar[hex.inventoryID]?.isObstaclePiece
  ) {
    return true
  }
  if (!hex.isVerticalClearanceHex) return false
  const openBaseHexes = openBaseHexTemplates[hex.inventoryID]
  const piece = boardPieces.find(({ uid }) => uid === hex.boardPieceUID)
  const definition = piecesSoFar[hex.inventoryID]
  if (
    !openBaseHexes ||
    !piece ||
    !definition ||
    hex.altitude !== altitude ||
    hex.altitude !== piece.altitude + 1
  ) {
    return false
  }
  const footprint = getPieceTemplateCoords({
    clickedHex: piece.pieceCoords,
    rotation: piece.rotation,
    template: definition.template,
    isVsTile: false,
  })
  return openBaseHexes.some(
    (index) =>
      footprint[index]?.q === coords.q &&
      footprint[index]?.r === coords.r &&
      footprint[index]?.s === coords.s,
  )
}

export function getOverlayCellConflicts({
  boardPieces,
  boardHexes,
  objectiveMarkers = [],
  followLand = true,
  reportConflict,
}: {
  boardPieces: BoardPieces
  boardHexes: BoardHexes
  objectiveMarkers?: readonly ObjectiveMarker[]
  followLand?: boolean
  reportConflict?: ReportConflict
}) {
  if (!followLand) return []

  const overlays: CenterOverlay[] = boardPieces
    .filter(({ inventoryID }) => isOverlay(inventoryID))
    .map((piece) => ({
      uid: piece.uid,
      cells: isStartZone(piece.inventoryID)
        ? [
            {
              cell: `hex:${piece.pieceCoords.q},${piece.pieceCoords.r},${piece.pieceCoords.s}`,
              bottom: piece.altitude,
              top: piece.altitude + 1,
              hexes: [piece.pieceCoords],
            },
          ]
        : getPieceFootprintCells(piece, boardHexes, boardPieces),
    }))
  const glyphsAndZones = overlays
  const markerOverlays = objectiveMarkers.map((marker) => ({
    uid: marker.uid,
    cells: markerCells(marker),
  }))

  const conflicts = new Set<string>()
  for (const overlay of glyphsAndZones) {
    const pieceConflicts = findCenterCellConflicts({
      cells: overlay.cells,
      uid: overlay.uid,
      boardHexes,
      boardPieces,
      reportConflict,
    })
    if (pieceConflicts.length) {
      conflicts.add(overlay.uid)
      for (const uid of pieceConflicts) conflicts.add(uid)
    }
  }

  const pairwiseOverlays = [
    ...glyphsAndZones.filter(({ uid }) => {
      const piece = boardPieces.find(({ uid: pieceUID }) => pieceUID === uid)
      return piece ? isGlyph(piece.inventoryID) : false
    }),
    ...markerOverlays,
  ]
  for (
    let firstIndex = 0;
    firstIndex < pairwiseOverlays.length;
    firstIndex += 1
  ) {
    const first = pairwiseOverlays[firstIndex]
    if (!first) continue
    for (const second of pairwiseOverlays.slice(firstIndex + 1)) {
      if (
        !first.cells.some((firstCell) =>
          second.cells.some((secondCell) => overlaps(firstCell, secondCell)),
        )
      ) {
        continue
      }
      conflicts.add(first.uid)
      conflicts.add(second.uid)
      if (reportConflict) {
        for (const a of first.cells) {
          for (const b of second.cells) {
            if (overlaps(a, b))
              reportConflict(
                first.uid,
                second.uid,
                intersectConflictContact(a, b),
              )
          }
        }
      }
    }
  }

  return [...conflicts]
}
