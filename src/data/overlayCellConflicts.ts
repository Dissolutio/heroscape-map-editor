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
  'Glyphs need a land cap or Marvel Ruin floor'

function isGlyph(inventoryID: string) {
  const terrain = piecesSoFar[inventoryID]?.terrain
  return (
    terrain === HexTerrain.glyphPower || terrain === HexTerrain.glyphTreasure
  )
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
) {
  if (!hex) return false
  if (
    hex.altitude === altitude &&
    hex.isCap === true &&
    (isSolidTerrainHex(hex.terrain) || isFluidTerrainHex(hex.terrain))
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
}: {
  boardPieces: BoardPieces
  boardHexes: BoardHexes
  objectiveMarkers?: readonly ObjectiveMarker[]
  followLand?: boolean
}) {
  if (!followLand) return []

  const overlays: CenterOverlay[] = boardPieces
    .filter(({ inventoryID }) => isGlyph(inventoryID))
    .map((piece) => ({
      uid: piece.uid,
      cells: getPieceFootprintCells(piece, boardHexes, boardPieces),
    }))
  overlays.push(
    ...objectiveMarkers.map((marker) => ({
      uid: marker.uid,
      cells: markerCells(marker),
    })),
  )

  const conflicts = new Set<string>()
  for (const overlay of overlays) {
    const pieceConflicts = findCenterCellConflicts({
      cells: overlay.cells,
      uid: overlay.uid,
      boardHexes,
      boardPieces,
    })
    if (pieceConflicts.length) {
      conflicts.add(overlay.uid)
      for (const uid of pieceConflicts) conflicts.add(uid)
    }
  }

  for (let firstIndex = 0; firstIndex < overlays.length; firstIndex += 1) {
    const first = overlays[firstIndex]
    if (!first) continue
    for (const second of overlays.slice(firstIndex + 1)) {
      if (
        !first.cells.some((firstCell) =>
          second.cells.some((secondCell) => overlaps(firstCell, secondCell)),
        )
      ) {
        continue
      }
      conflicts.add(first.uid)
      conflicts.add(second.uid)
    }
  }

  return [...conflicts]
}
