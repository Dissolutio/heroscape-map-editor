import type { BoardHexes, BoardPieces } from '../types'
import type { MovePieceArgs } from './movePieces'
import {
  getObjectiveMarkerFootprint,
  type ObjectiveMarker,
} from './objectiveMarkers'
import { isOverlaySurface } from './overlayCellConflicts'
import { hexUtilsRotateAroundOrigin_000 } from '../utils/hex-utils'
import { genBoardHexID } from '../utils/map-utils'

export function moveObjectiveMarkersWithPieces(
  objectiveMarkers: ObjectiveMarker[] | undefined,
  boardPieces: BoardPieces,
  boardHexes: BoardHexes,
  moves: readonly MovePieceArgs[],
) {
  if (!objectiveMarkers?.length || !moves.length) return objectiveMarkers

  const piecesByUID = new Map(boardPieces.map((piece) => [piece.uid, piece]))
  const movesByUID = new Map(moves.map((move) => [move.uid, move]))
  let movedMarkers: ObjectiveMarker[] | undefined

  for (const [index, marker] of objectiveMarkers.entries()) {
    const support = getObjectiveMarkerFootprint(marker)
      .map((coords) => {
        const hex = boardHexes[genBoardHexID(coords)]
        if (
          !hex ||
          !isOverlaySurface(
            hex,
            coords,
            marker.anchor.altitude,
            boardPieces,
            true,
          )
        ) {
          return undefined
        }
        const piece = piecesByUID.get(hex.boardPieceUID ?? '')
        const move = movesByUID.get(piece?.uid ?? '')
        return piece && move ? { piece, move } : undefined
      })
      .find((entry) => entry !== undefined)
    if (!support) continue

    const { piece, move } = support
    const rotationSteps = (move.newRotation ?? piece.rotation) - piece.rotation
    if (!Number.isInteger(rotationSteps)) continue
    const rotation = ((rotationSteps % 6) + 6) % 6
    const relative = {
      q: marker.anchor.q - piece.pieceCoords.q,
      r: marker.anchor.r - piece.pieceCoords.r,
      s: marker.anchor.s - piece.pieceCoords.s,
    }
    const rotated = hexUtilsRotateAroundOrigin_000(relative, rotation)
    const movedMarker: ObjectiveMarker = {
      ...marker,
      anchor: {
        q: move.newPieceCoords.q + rotated.q,
        r: move.newPieceCoords.r + rotated.r,
        s: move.newPieceCoords.s + rotated.s,
        altitude:
          marker.anchor.altitude +
          (move.newAltitude ?? piece.altitude) -
          piece.altitude,
      },
      rotation: ((marker.rotation + rotation) %
        6) as ObjectiveMarker['rotation'],
    }
    if (
      movedMarker.anchor.q === marker.anchor.q &&
      movedMarker.anchor.r === marker.anchor.r &&
      movedMarker.anchor.s === marker.anchor.s &&
      movedMarker.anchor.altitude === marker.anchor.altitude &&
      movedMarker.rotation === marker.rotation
    ) {
      continue
    }
    if (!movedMarkers) movedMarkers = [...objectiveMarkers]
    movedMarkers[index] = movedMarker
  }

  return movedMarkers ?? objectiveMarkers
}
