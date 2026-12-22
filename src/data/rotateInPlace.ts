import type { BoardPiece, CubeCoordinate } from '../types'
import type { MovePieceArgs } from './movePieces'
import { piecesSoFar } from './pieces'
import getPieceTemplateCoords from './rotationTransforms'
import { worldToCube } from './dragMove'
import { cubeToPixel } from '../utils/hex-utils'

const origin: CubeCoordinate = { q: 0, r: 0, s: 0 }

function getFootprintCenter(piece: BoardPiece, rotation: number) {
  const definition = piecesSoFar[piece.inventoryID]
  const coords = definition
    ? getPieceTemplateCoords({
        clickedHex: piece.pieceCoords,
        rotation,
        template: definition.template,
        isVsTile: false,
      })
    : [piece.pieceCoords]
  const pixels = coords.map(cubeToPixel)
  const count = pixels.length || 1
  return {
    x: pixels.reduce((sum, point) => sum + point.x, 0) / count,
    z: pixels.reduce((sum, point) => sum + point.y, 0) / count,
  }
}

function getFootprintOffsetCenter(piece: BoardPiece, rotation: number) {
  const definition = piecesSoFar[piece.inventoryID]
  const coords = definition
    ? getPieceTemplateCoords({
        clickedHex: origin,
        rotation,
        template: definition.template,
        isVsTile: false,
      })
    : [origin]
  const pixels = coords.map(cubeToPixel)
  const count = pixels.length || 1
  return {
    x: pixels.reduce((sum, point) => sum + point.x, 0) / count,
    z: pixels.reduce((sum, point) => sum + point.y, 0) / count,
  }
}

export function rotatePiecesInPlace(
  pieces: readonly BoardPiece[],
  targetRotations: ReadonlyMap<string, number>,
  direction: 1 | -1,
): MovePieceArgs[] {
  if (!pieces.length) return []
  const centers = pieces.map((piece) => ({
    piece,
    center: getFootprintCenter(piece, piece.rotation),
  }))
  const groupCenter = centers.reduce(
    (center, { center: pieceCenter }) => ({
      x: center.x + pieceCenter.x / centers.length,
      z: center.z + pieceCenter.z / centers.length,
    }),
    { x: 0, z: 0 },
  )
  const firstPiece = pieces[0]
  const firstRotation = firstPiece && targetRotations.get(firstPiece.uid)
  const rawDelta =
    firstPiece && firstRotation !== undefined
      ? firstRotation - firstPiece.rotation
      : direction
  const normalizedDelta = ((((rawDelta + 3) % 6) + 6) % 6) - 3
  const angle = normalizedDelta * (Math.PI / 3)
  const cosine = Math.cos(angle)
  const sine = Math.sin(angle)

  return centers.flatMap(({ piece, center }) => {
    const newRotation = targetRotations.get(piece.uid)
    if (newRotation === undefined) return []
    const relativeX = center.x - groupCenter.x
    const relativeZ = center.z - groupCenter.z
    const rotatedCenter = {
      x: groupCenter.x + relativeX * cosine - relativeZ * sine,
      z: groupCenter.z + relativeX * sine + relativeZ * cosine,
    }
    const footprintOffset = getFootprintOffsetCenter(piece, newRotation)
    const coords = worldToCube(
      rotatedCenter.x - footprintOffset.x,
      rotatedCenter.z - footprintOffset.z,
    )
    return [
      {
        uid: piece.uid,
        newPieceCoords: coords,
        newRotation,
      },
    ]
  })
}
