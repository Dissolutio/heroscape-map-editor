import { describe, expect, it } from 'vitest'
import { rotatePiecesInPlace } from '../data/rotateInPlace'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import type { BoardPiece, CubeCoordinate } from '../types'
import { Pieces } from '../types'
import { cubeToPixel } from '../utils/hex-utils'
import { rotateCubeCoordinate } from '../data/rotateGroup'
import { getPieceEdgeId } from '../data/hexGrid/pieceFeatures'
import { getRotationByListStep } from '../controls/getPossibleRotationsForPenMode'

const at = (q: number, r: number): CubeCoordinate => ({
  q,
  r,
  s: -q - r,
})

const piece = (
  uid: string,
  inventoryID: string,
  pieceCoords: CubeCoordinate,
): BoardPiece => ({
  uid,
  inventoryID,
  pieceCoords,
  altitude: 0,
  rotation: 0,
})

function footprintCenter(
  boardPiece: BoardPiece,
  pieceCoords: CubeCoordinate,
  rotation: number,
) {
  const definition = piecesSoFar[boardPiece.inventoryID]
  if (!definition) throw new Error('Missing fixture piece')
  const points = getPieceTemplateCoords({
    clickedHex: pieceCoords,
    rotation,
    template: definition.template,
    isVsTile: false,
  }).map(cubeToPixel)
  return {
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    z: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  }
}

describe('rotatePiecesInPlace', () => {
  it('keeps a multi-hex piece centre fixed while its footprint turns', () => {
    const tile = piece('tile', Pieces.grass3, at(4, -2))
    const before = footprintCenter(tile, tile.pieceCoords, tile.rotation)
    const [move] = rotatePiecesInPlace([tile], new Map([[tile.uid, 1]]), 1)
    if (!move) throw new Error('Expected a rotation move')
    const after = footprintCenter(
      tile,
      move.newPieceCoords,
      move.newRotation ?? tile.rotation,
    )
    // A turned triangle's nearest fit is exactly one hex radius away.
    expect(
      Math.hypot(after.x - before.x, after.z - before.z),
    ).toBeLessThanOrEqual(1 + 1e-6)
  })

  it('rotates a selected cluster around its shared visual centre', () => {
    const pieces = [
      piece('center', Pieces.grass1, at(0, 0)),
      piece('east', Pieces.grass1, at(1, 0)),
      piece('south-east', Pieces.grass1, at(0, 1)),
      piece('west', Pieces.grass1, at(-1, 1)),
      piece('west-south', Pieces.grass1, at(-1, 0)),
      piece('north-west', Pieces.grass1, at(0, -1)),
      piece('north-east', Pieces.grass1, at(1, -1)),
    ]
    const moves = rotatePiecesInPlace(
      pieces,
      new Map(pieces.map(({ uid }) => [uid, 1])),
      1,
    )
    const moved = new Map(moves.map((move) => [move.uid, move.newPieceCoords]))
    expect(moves).toHaveLength(pieces.length)
    for (const boardPiece of pieces) {
      expect(moved.get(boardPiece.uid)).toEqual(
        rotateCubeCoordinate(boardPiece.pieceCoords, 1),
      )
    }
  })

  const turn = (
    pieces: BoardPiece[],
    direction: 1 | -1,
    rotationStep = (p: BoardPiece) =>
      getRotationByListStep(p.inventoryID, p.rotation, direction),
  ) => {
    const moves = new Map(
      rotatePiecesInPlace(
        pieces,
        new Map(pieces.map((p) => [p.uid, rotationStep(p)])),
        direction,
      ).map((move) => [move.uid, move]),
    )
    return pieces.map((p) => {
      const move = moves.get(p.uid)
      if (!move) throw new Error(`No rotation move for ${p.uid}`)
      return {
        ...p,
        pieceCoords: move.newPieceCoords,
        rotation: move.newRotation ?? p.rotation,
      }
    })
  }

  it('never lets any piece drift or leave its spot over full turns', () => {
    const drifted: string[] = []
    let movedOrigins = 0
    for (const inventoryID of Object.keys(piecesSoFar)) {
      for (const direction of [1, -1] as const) {
        const start = piece('a', inventoryID, at(10, 10))
        const center = footprintCenter(start, start.pieceCoords, 0)
        const isEdgePiece =
          inventoryID !== Pieces.roadWall && getPieceEdgeId(start) !== null
        let current = start
        for (let step = 0; step < 24; step++) {
          current = turn([current], direction)[0]
          const { q, r } = current.pieceCoords
          if (q !== 10 || r !== 10) movedOrigins++
          const now = footprintCenter(
            current,
            current.pieceCoords,
            current.rotation,
          )
          const offset = Math.hypot(now.x - center.x, now.z - center.z)
          // One hex radius is as near as the grid allows.
          if (!isEdgePiece && offset > 1 + 1e-6) {
            drifted.push(`${inventoryID} step ${step}: ${offset.toFixed(2)}`)
          }
          if (current.rotation === 0 && (q !== 10 || r !== 10)) {
            drifted.push(`${inventoryID} did not return after a full turn`)
          }
        }
      }
    }
    expect(drifted).toEqual([])
    // Guards against the check passing because nothing turned in place.
    expect(movedOrigins).toBeGreaterThan(0)
  })

  it('brings a group back exactly, with its shape intact, after a full turn', () => {
    const groups = [
      [
        piece('a', Pieces.grass1, at(4, 4)),
        piece('b', Pieces.grass1, at(5, 4)),
      ],
      [
        piece('a', Pieces.grass1, at(4, 4)),
        piece('b', Pieces.grass1, at(5, 4)),
        piece('c', Pieces.grass1, at(4, 5)),
      ],
      [
        piece('a', Pieces.grass3, at(4, 4)),
        piece('b', Pieces.grass2, at(7, 4)),
      ],
      [
        piece('a', Pieces.grass1, at(4, 4)),
        piece('b', Pieces.grass1, at(5, 5)),
      ],
    ]
    const hexDistance = (a: CubeCoordinate, b: CubeCoordinate) =>
      Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.s - b.s))
    for (const start of groups) {
      for (const direction of [1, -1] as const) {
        let current = start
        for (let step = 0; step < 6; step++) {
          current = turn(current, direction)
          expect(
            hexDistance(current[0].pieceCoords, current[1].pieceCoords),
          ).toBe(hexDistance(start[0].pieceCoords, start[1].pieceCoords))
        }
        for (const [index, p] of current.entries()) {
          expect(p.rotation).toBe(0)
          expect({ ...p.pieceCoords }).toEqual({ ...start[index].pieceCoords })
        }
      }
    }
  })
})
