import type { BoardHexes, BoardPieces, HexMap } from '../types'
import { HexTerrain } from '../types'
import { genBoardHexID } from '../utils/map-utils'
import { getTableHex, isWithinInfiniteMapCoordinateLimit } from './tableHex'
import {
  getObjectiveMarkerFootprint,
  type ObjectiveMarker,
} from './objectiveMarkers'
import {
  getOverlayCellConflicts,
  isOverlaySurface,
} from './overlayCellConflicts'

/** In 2D the level matters, so say which one it is. */
export const getMarkerSurfaceMessage = (cameraMode: string) =>
  cameraMode === 'birdsEye'
    ? 'Markers go on top of a piece or the table, one level above it.'
    : 'Markers must fit on a supported space.'

export type ObjectiveMarkerPlacementStatus =
  | { status: 'ok'; footprint: ReturnType<typeof getObjectiveMarkerFootprint> }
  | {
      status: 'conflict'
      footprint: ReturnType<typeof getObjectiveMarkerFootprint>
      conflictedUIDs: string[]
    }
  | {
      status: 'blocked'
      reason: 'outOfBounds' | 'coordinateLimit' | 'unsupported'
      footprint: ReturnType<typeof getObjectiveMarkerFootprint>
    }

export function getObjectiveMarkerPlacementStatus({
  marker,
  boardHexes,
  mapHexIDs,
  markers,
  boardPieces = [],
  hexMap,
  followLand = true,
}: {
  marker: ObjectiveMarker
  boardHexes: BoardHexes
  mapHexIDs: ReadonlySet<string>
  hexMap?: Pick<HexMap, 'shape'>
  markers: readonly ObjectiveMarker[]
  boardPieces?: BoardPieces
  followLand?: boolean
}): ObjectiveMarkerPlacementStatus {
  const footprint = getObjectiveMarkerFootprint(marker)
  const outsideTable = footprint.find(
    (hex) => !mapHexIDs.has(genBoardHexID({ ...hex, altitude: 0 })),
  )
  if (outsideTable) {
    if (
      hexMap?.shape === 'infinite' &&
      !isWithinInfiniteMapCoordinateLimit(outsideTable)
    ) {
      return { status: 'blocked', reason: 'coordinateLimit', footprint }
    }
    return { status: 'blocked', reason: 'outOfBounds', footprint }
  }
  if (
    footprint.some((hex) => {
      const surface =
        boardHexes[genBoardHexID(hex)] ??
        (marker.anchor.altitude === 0 && hexMap
          ? getTableHex(hexMap, boardHexes, hex)
          : undefined)
      const isTableSurface =
        marker.anchor.altitude === 0 &&
        surface?.isCap === true &&
        surface.terrain === HexTerrain.empty
      return !(
        isTableSurface ||
        isOverlaySurface(
          surface,
          hex,
          marker.anchor.altitude,
          boardPieces,
          true,
        )
      )
    })
  ) {
    return { status: 'blocked', reason: 'unsupported', footprint }
  }
  const conflictUIDs = getOverlayCellConflicts({
    boardPieces,
    boardHexes,
    objectiveMarkers: [
      ...markers.filter((other) => other.uid !== marker.uid),
      marker,
    ],
    followLand,
  })
  if (conflictUIDs.includes(marker.uid)) {
    return {
      status: 'conflict',
      footprint,
      conflictedUIDs: conflictUIDs,
    }
  }
  return { status: 'ok', footprint }
}
