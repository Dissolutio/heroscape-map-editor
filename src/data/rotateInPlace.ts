import type { BoardPiece, CubeCoordinate } from '../types'
import { Pieces } from '../types'
import { cubeToPixel } from '../utils/hex-utils'
import { worldToCube } from './dragMove'
import { getPieceEdgeId } from './hexGrid/pieceFeatures'
import type { MovePieceArgs } from './movePieces'
import { piecesSoFar } from './pieces'
import { rotateGroupAroundPivot } from './rotateGroup'
import getPieceTemplateCoords from './rotationTransforms'

type Point = { x: number; z: number }

const ORIGIN: CubeCoordinate = { q: 0, r: 0, s: 0 }
const EPSILON = 1e-6

const add = (a: CubeCoordinate, b: CubeCoordinate): CubeCoordinate => ({
  q: a.q + b.q,
  r: a.r + b.r,
  s: a.s + b.s,
})
const subtract = (a: CubeCoordinate, b: CubeCoordinate): CubeCoordinate => ({
  q: a.q - b.q,
  r: a.r - b.r,
  s: a.s - b.s,
})
const toPoint = (coords: CubeCoordinate): Point => {
  const { x, y } = cubeToPixel(coords)
  return { x, z: y }
}
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

function getFootprint(
  inventoryID: string,
  pieceCoords: CubeCoordinate,
  rotation: number,
): CubeCoordinate[] {
  const definition = piecesSoFar[inventoryID]
  const coords = definition
    ? getPieceTemplateCoords({
        clickedHex: pieceCoords,
        rotation,
        template: definition.template,
        isVsTile: false,
      })
    : []
  return coords.length ? coords : [pieceCoords]
}

function getCenter(coords: readonly CubeCoordinate[]): Point {
  const points = coords.map(toPoint)
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    z: points.reduce((sum, point) => sum + point.z, 0) / points.length,
  }
}

/** The hexes whose centres could be nearest to a point, ties included. */
function getNearbyHexes(point: Point): CubeCoordinate[] {
  const { q, r } = worldToCube(point.x, point.z)
  return [
    [0, 0],
    [1, 0],
    [0, 1],
    [-1, 1],
    [-1, 0],
    [0, -1],
    [1, -1],
  ].map(([dq, dr]) => ({ q: q + dq, r: r + dr, s: -(q + dq) - (r + dr) }))
}

/**
 * Where a piece's origin hex sits, for one rotation, when the piece is turned
 * in place from rotation 0 at the origin. It depends only on the piece and the
 * rotation, never on the previous step, so a full turn always comes back to
 * the starting hexes. Rounding step by step made 2- and 3-hex tiles walk.
 */
function getInPlaceOriginOffset(
  inventoryID: string,
  rotation: number,
): CubeCoordinate {
  const target = getCenter(getFootprint(inventoryID, ORIGIN, 0))
  const center = getCenter(getFootprint(inventoryID, ORIGIN, rotation))
  const options = getNearbyHexes({
    x: target.x - center.x,
    z: target.z - center.z,
  }).map((offset) => {
    const point = toPoint(offset)
    return {
      offset,
      center: { x: center.x + point.x, z: center.z + point.z },
    }
  })
  // Several fits can be equally near. Choosing by where the footprint lands
  // keeps rotations with the same shape on the same hexes.
  options.sort((a, b) => {
    const nearer = distance(a.center, target) - distance(b.center, target)
    if (Math.abs(nearer) > EPSILON) return nearer
    const dz = a.center.z - b.center.z
    return Math.abs(dz) > EPSILON ? dz : a.center.x - b.center.x
  })
  return options[0].offset
}

/**
 * The hex a group turns around: the one nearest its visual centre. Ties are
 * broken by the group's own hexes, so the choice turns with the group and
 * repeated rotations keep the same pivot.
 */
function getGroupPivot(pieces: readonly BoardPiece[]): CubeCoordinate {
  const cells = [...pieces]
    .sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0))
    .flatMap((piece) =>
      getFootprint(piece.inventoryID, piece.pieceCoords, piece.rotation),
    )
  const center = getCenter(cells)
  const points = cells.map(toPoint)
  const side = (point: Point) => {
    for (const cell of points) {
      const cross =
        (cell.x - center.x) * (point.z - center.z) -
        (cell.z - center.z) * (point.x - center.x)
      if (Math.abs(cross) > EPSILON) return cross
    }
    return 0
  }
  return getNearbyHexes(center).sort((a, b) => {
    const pointA = toPoint(a)
    const pointB = toPoint(b)
    const nearer = distance(pointA, center) - distance(pointB, center)
    if (Math.abs(nearer) > EPSILON) return nearer
    for (const cell of points) {
      const closer = distance(pointA, cell) - distance(pointB, cell)
      if (Math.abs(closer) > EPSILON) return closer
    }
    return side(pointA) - side(pointB)
  })[0]
}

/**
 * Turns one piece around its visual centre, or a group rigidly around the hex
 * nearest its shared centre.
 */
export function rotatePiecesInPlace(
  pieces: readonly BoardPiece[],
  targetRotations: ReadonlyMap<string, number>,
  direction: 1 | -1,
): MovePieceArgs[] {
  if (pieces.length > 1) {
    return rotateGroupAroundPivot(pieces, getGroupPivot(pieces), direction)
  }
  return pieces.flatMap((piece) => {
    const newRotation = targetRotations.get(piece.uid)
    if (newRotation === undefined) return []
    // Battlements and rope ladders sit on an edge of their anchor hex.
    const newPieceCoords =
      piece.inventoryID !== Pieces.roadWall && getPieceEdgeId(piece) !== null
        ? piece.pieceCoords
        : add(
            subtract(
              piece.pieceCoords,
              getInPlaceOriginOffset(piece.inventoryID, piece.rotation),
            ),
            getInPlaceOriginOffset(piece.inventoryID, newRotation),
          )
    return [{ uid: piece.uid, newPieceCoords, newRotation }]
  })
}
