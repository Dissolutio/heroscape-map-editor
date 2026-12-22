import { describe, expect, it } from 'vitest'
import { rotatePiecesInPlace } from '../data/rotateInPlace'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import type { BoardPiece, CubeCoordinate } from '../types'
import { Pieces } from '../types'
import { cubeToPixel } from '../utils/hex-utils'
import { rotateCubeCoordinate } from '../data/rotateGroup'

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
    expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeLessThan(1)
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
})
