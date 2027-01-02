import type { BoardHexes, BoardPieces } from '../types'
import type { ObjectiveMarker } from './objectiveMarkers'
import { getObjectiveMarkerFootprint } from './objectiveMarkers'
import { isGlyphBoardPiece, isStartZoneBoardPiece } from './startZoneVisibility'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { genBoardHexID } from '../utils/map-utils'

type FloatingOverlays = {
  boardPieces: BoardPieces
  objectiveMarkers: ObjectiveMarker[] | undefined
}

const columnKey = ({ q, r }: { q: number; r: number }) => `${q},${r}`

function landSurfaceAltitudes(boardHexes: BoardHexes) {
  const surfaces = new Map<string, number>()
  for (const hex of Object.values(boardHexes)) {
    if (!isSolidTerrainHex(hex.terrain) && !isFluidTerrainHex(hex.terrain)) {
      continue
    }
    const key = columnKey(hex)
    if (hex.altitude > (surfaces.get(key) ?? 0)) {
      surfaces.set(key, hex.altitude)
    }
  }
  return surfaces
}

function spotWasFilled(
  previousBoardHexes: BoardHexes,
  boardHexes: BoardHexes,
  coords: { q: number; r: number; s: number },
  altitude: number,
) {
  const hexID = genBoardHexID({ ...coords, altitude })
  const previous = previousBoardHexes[hexID]
  const current = boardHexes[hexID]
  return current?.isCap === false && previous?.isCap !== false
}

export function floatOverlaysWithChangedLand({
  previousBoardHexes,
  boardHexes,
  boardPieces,
  objectiveMarkers,
  excludePieceUIDs,
}: {
  previousBoardHexes: BoardHexes
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  objectiveMarkers: ObjectiveMarker[] | undefined
  excludePieceUIDs?: ReadonlySet<string>
}): FloatingOverlays {
  const previousSurfaces = landSurfaceAltitudes(previousBoardHexes)
  const surfaces = landSurfaceAltitudes(boardHexes)
  const changedColumns = new Set<string>()
  for (const key of new Set([...previousSurfaces.keys(), ...surfaces.keys()])) {
    if ((previousSurfaces.get(key) ?? 0) !== (surfaces.get(key) ?? 0)) {
      changedColumns.add(key)
    }
  }
  if (!changedColumns.size) return { boardPieces, objectiveMarkers }

  let nextBoardPieces = boardPieces
  for (const [index, piece] of boardPieces.entries()) {
    if (
      (!isGlyphBoardPiece(piece) && !isStartZoneBoardPiece(piece)) ||
      excludePieceUIDs?.has(piece.uid) ||
      !changedColumns.has(columnKey(piece.pieceCoords))
    ) {
      continue
    }
    const currentColumn = columnKey(piece.pieceCoords)
    const surfaceAltitude = surfaces.get(currentColumn) ?? 0
    const wasDisplaced = spotWasFilled(
      previousBoardHexes,
      boardHexes,
      piece.pieceCoords,
      piece.altitude,
    )
    if (surfaceAltitude > piece.altitude && !wasDisplaced) continue
    const altitude = surfaceAltitude
    if (altitude === piece.altitude) continue
    if (nextBoardPieces === boardPieces) nextBoardPieces = [...boardPieces]
    nextBoardPieces[index] = { ...piece, altitude }
  }

  let nextObjectiveMarkers: ObjectiveMarker[] | undefined
  if (objectiveMarkers && objectiveMarkers.length > 0) {
    for (const [index, marker] of objectiveMarkers.entries()) {
      const footprint = getObjectiveMarkerFootprint(marker)
      if (!footprint.some((hex) => changedColumns.has(columnKey(hex)))) {
        continue
      }
      const wasDisplaced = footprint.some((hex) =>
        spotWasFilled(
          previousBoardHexes,
          boardHexes,
          hex,
          marker.anchor.altitude,
        ),
      )
      const altitude = Math.max(
        ...footprint.map((hex) => surfaces.get(columnKey(hex)) ?? 0),
      )
      if (altitude > marker.anchor.altitude && !wasDisplaced) continue
      if (altitude === marker.anchor.altitude) continue
      if (!nextObjectiveMarkers) {
        nextObjectiveMarkers = [...objectiveMarkers]
      }
      nextObjectiveMarkers[index] = {
        ...marker,
        anchor: { ...marker.anchor, altitude },
      }
    }
  }

  return {
    boardPieces: nextBoardPieces,
    objectiveMarkers: nextObjectiveMarkers ?? objectiveMarkers,
  }
}
