import { describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { convertMapShape } from '../data/convertMapShape'
import type { BoardPiece, HexMap } from '../types'

const piece = (uid: string, q: number, r: number): BoardPiece => ({
  uid,
  inventoryID: 'g1',
  altitude: 0,
  rotation: 0,
  pieceCoords: { q, r, s: -q - r },
})
const offsets = (pieces: BoardPiece[]) => {
  const [first] = pieces
  return pieces.map(({ uid, pieceCoords }) => [
    uid,
    pieceCoords.q - first.pieceCoords.q,
    pieceCoords.r - first.pieceCoords.r,
  ])
}

describe('an infinite map converted with content across zero', () => {
  it.each([
    ['rectangle', -6],
    ['rectangle', -5],
    ['hexagon', -6],
    ['hexagon', -5],
  ] as const)(
    'reloads as a %s with its content intact (top row %i)',
    (shape, top) => {
      const hexMap: HexMap = {
        id: 'infinite',
        name: 'Infinite',
        author: '',
        version: 1,
        shape: 'infinite',
        width: 0,
        length: 0,
      }
      const pieces = [piece('a', 4, top), piece('b', -7, 3), piece('c', 0, 5)]
      const converted = convertMapShape(hexMap, pieces, shape)
      if (!converted.ok) throw new Error(converted.error)
      const now = buildupJsonFileMap(
        converted.boardPieces,
        converted.hexMap,
        undefined,
        undefined,
        { preserveOrigin: true },
      )
      expect(now.droppedPieces).toEqual([])
      expect(now.boardPieces).toEqual(pieces)

      const saved = JSON.parse(JSON.stringify(now))
      const reloaded = buildupJsonFileMap(saved.boardPieces, saved.hexMap)
      expect(reloaded.droppedPieces).toEqual([])
      expect(offsets(reloaded.boardPieces)).toEqual(offsets(pieces))
      expect(reloaded.hexMap).toMatchObject({
        shape,
        width: now.hexMap.width,
        length: now.hexMap.length,
      })
      expect(Object.keys(reloaded.boardHexes)).toHaveLength(
        Object.keys(now.boardHexes).length,
      )
    },
  )
})
