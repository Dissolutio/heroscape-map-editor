import type { BoardHexes, BoardPieces } from '../types'
import { HexTerrain } from '../types'
import { genBoardHexID } from '../utils/map-utils'
import {
  getObjectiveMarkerFootprint,
  type ObjectiveMarker,
} from './objectiveMarkers'
import {
  getOverlayCellConflicts,
  isOverlaySurface,
} from './overlayCellConflicts'

export type ObjectiveMarkerPlacementStatus =
  | { status: 'ok'; footprint: ReturnType<typeof getObjectiveMarkerFootprint> }
  | {
      status: 'conflict'
      footprint: ReturnType<typeof getObjectiveMarkerFootprint>
      conflictedUIDs: string[]
    }
  | {
      status: 'blocked'
      reason: 'outOfBounds' | 'unsupported'
      footprint: ReturnType<typeof getObjectiveMarkerFootprint>
    }

export function getObjectiveMarkerPlacementStatus({
  marker,
  boardHexes,
  mapHexIDs,
  markers,
  boardPieces = [],
  followLand = true,
}: {
  marker: ObjectiveMarker
  boardHexes: BoardHexes
  mapHexIDs: ReadonlySet<string>
  markers: readonly ObjectiveMarker[]
  boardPieces?: BoardPieces
  followLand?: boolean
}): ObjectiveMarkerPlacementStatus {
  const footprint = getObjectiveMarkerFootprint(marker)
  if (
    footprint.some(
      (hex) => !mapHexIDs.has(genBoardHexID({ ...hex, altitude: 0 })),
    )
  ) {
    return { status: 'blocked', reason: 'outOfBounds', footprint }
  }
  if (
    footprint.some((hex) => {
      const surface = boardHexes[genBoardHexID(hex)]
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
