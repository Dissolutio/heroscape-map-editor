import { describe, expect, it } from 'vitest'
import scene from '../icon-studio/category-maps/Ship_Void.json'
import { getPieceConflicts } from '../data/rebuildBoardState'
import { hexUtilsRotateAroundOrigin_000 } from '../utils/hex-utils'

describe('ship scene', () => {
  it('keeps the ship bow and wall clear at every rotation and in either order', () => {
    for (let rotation = 0; rotation < 6; rotation++) {
      const ships = scene.boardPieces
        .filter((piece) => ['sb', 'sl'].includes(piece.inventoryID))
        .map((piece) => ({
          ...piece,
          rotation: (piece.rotation + rotation) % 6,
          pieceCoords: hexUtilsRotateAroundOrigin_000(
            piece.pieceCoords,
            rotation,
          ),
        }))
      for (const pieces of [ships, [...ships].reverse()]) {
        expect(getPieceConflicts(pieces, pieces[0].uid)).toEqual([])
      }
    }
  })
})

it('allows strict placement of the connected ships in either order', async () => {
  const { makeTable, place } = await import('./helpers/board')
  const ships = scene.boardPieces.filter((piece) =>
    ['sb', 'sl'].includes(piece.inventoryID),
  )
  for (const pieces of [ships, [...ships].reverse()]) {
    let board = makeTable(12)
    for (const piece of pieces) {
      const result = place({
        board,
        pieceID: piece.inventoryID,
        at: piece.pieceCoords,
        altitude: piece.altitude,
        rotation: piece.rotation,
        uid: piece.uid,
      })
      expect(result.error).toBeUndefined()
      expect(result.displacedUIDs).toEqual([])
      board = { ...board, ...result.board }
    }
  }
})

it('still reports genuinely overlapping ships', () => {
  const ships = scene.boardPieces.filter((piece) =>
    ['sb', 'sl'].includes(piece.inventoryID),
  )
  const shifted = ships.map((piece) =>
    piece.inventoryID === 'sl'
      ? { ...piece, pieceCoords: { ...ships[0].pieceCoords } }
      : piece,
  )
  expect(
    getPieceConflicts(shifted, shifted[0].uid).map(({ otherUID }) => otherUID),
  ).toContain(shifted[1].uid)
})
