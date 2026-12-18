import type { ObjectiveMarker } from '../data/objectiveMarkers'
import {
  isGlyphBoardPiece,
  isStartZoneBoardPiece,
} from '../data/startZoneVisibility'
import type { BoardPiece } from '../types'

export type OverlayPageLayer = {
  currentUIDs: ReadonlySet<string>
  subLevelUIDs: ReadonlySet<string>
  stackedUIDs: ReadonlySet<string>
}

type OverlayItem = {
  uid: string
  q: number
  r: number
  s: number
  altitude: number
}

const hexKey = ({ q, r, s }: Pick<OverlayItem, 'q' | 'r' | 's'>) =>
  `${q},${r},${s}`

function getOverlayItems(
  boardPieces: readonly BoardPiece[],
  objectiveMarkers: readonly ObjectiveMarker[],
): OverlayItem[] {
  return [
    ...boardPieces
      .filter(
        (piece) => isGlyphBoardPiece(piece) || isStartZoneBoardPiece(piece),
      )
      .map(({ uid, pieceCoords, altitude }) => ({
        uid,
        ...pieceCoords,
        altitude,
      })),
    ...objectiveMarkers.map(({ uid, anchor }) => ({
      uid,
      ...anchor,
    })),
  ]
}

// Each page highlights the corresponding bottom-to-top overlay at every hex.
// A single overlay still produces one page, preserving the existing export.
export function getOverlayPageLayers(
  boardPieces: readonly BoardPiece[],
  objectiveMarkers: readonly ObjectiveMarker[] = [],
): OverlayPageLayer[] {
  const stacksByHex = new Map<string, OverlayItem[]>()
  for (const overlay of getOverlayItems(boardPieces, objectiveMarkers)) {
    const key = hexKey(overlay)
    const stack = stacksByHex.get(key)
    if (stack) stack.push(overlay)
    else stacksByHex.set(key, [overlay])
  }

  const stacks = [...stacksByHex.values()]
  const stackedUIDs = new Set(
    stacks.flatMap((stack) =>
      stack.length > 1 ? stack.map(({ uid }) => uid) : [],
    ),
  )
  for (const stack of stacks) {
    stack.sort((first, second) => first.altitude - second.altitude)
  }
  const allUIDs = new Set(
    stacks.flatMap((stack) => stack.map(({ uid }) => uid)),
  )
  const pageCount = Math.max(1, ...stacks.map((stack) => stack.length))

  return Array.from({ length: pageCount }, (_, index) => {
    const currentUIDs = new Set(
      stacks.flatMap((stack) => (stack[index] ? [stack[index].uid] : [])),
    )
    return {
      currentUIDs,
      subLevelUIDs: new Set(
        [...allUIDs].filter((uid) => !currentUIDs.has(uid)),
      ),
      stackedUIDs,
    }
  })
}
