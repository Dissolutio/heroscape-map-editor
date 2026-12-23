import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { convertMapShape } from '../data/convertMapShape'
import { computeConflictedPieceUIDs } from '../data/rebuildBoardState'
import { getSetConstrainedInventory } from '../utils/terrain-constraints'
import type { BoardPiece, HexMap } from '../types'
import { normalizeBoardPieces } from '../utils/map-utils'

const mapData = JSON.parse(
  readFileSync(
    new URL(
      '../../public/json-maps/AoA_1_The_Shattered_Table.json',
      import.meta.url,
    ),
    'utf8',
  ),
) as {
  hexMap: HexMap
  boardPieces: Record<string, string>
}

const pieceEntries = Object.entries(mapData.boardPieces).sort(([a], [b]) =>
  a < b ? -1 : a > b ? 1 : 0,
)

const withoutUID = ({ uid: _uid, ...piece }: BoardPiece) => piece

describe('default Age of Annihilation map', () => {
  it('is infinite with one AoA master set and preserves its original pieces', () => {
    expect(mapData.hexMap).toMatchObject({
      shape: 'infinite',
      setsUsed: ['C'],
    })
    expect(pieceEntries).toHaveLength(68)
    expect(
      createHash('sha256')
        .update(JSON.stringify(pieceEntries))
        .digest('hex'),
    ).toBe('657bf84b496ffc38d8776fe1e09ccdb83d7c56834e45be468a39b5b2cbfdc9d1')

    const boardPieces = normalizeBoardPieces(Object.keys(mapData.boardPieces))
    const converted = convertMapShape(
      { ...mapData.hexMap, shape: 'rectangle' },
      boardPieces,
      'infinite',
    )
    if (!converted.ok) throw new Error('Expected map conversion to succeed')
    expect(converted.hexMap).toEqual(mapData.hexMap)
    expect(converted.boardPieces.map(withoutUID)).toEqual(
      boardPieces.map(withoutUID),
    )
  })

  it('loads without conflicts or exceeding the AoA set inventory', () => {
    const boardPieces = normalizeBoardPieces(Object.keys(mapData.boardPieces))
    const loaded = buildupJsonFileMap(boardPieces, mapData.hexMap)
    const setInventory = getSetConstrainedInventory(loaded.hexMap.setsUsed)
    const usedInventory = loaded.boardPieces.reduce<Record<string, number>>(
      (counts, piece) => {
        counts[piece.inventoryID] = (counts[piece.inventoryID] ?? 0) + 1
        return counts
      },
      {},
    )

    expect(loaded.droppedPieces).toEqual([])
    expect(loaded.boardPieces).toHaveLength(68)
    expect(computeConflictedPieceUIDs(loaded.boardPieces)).toEqual([])
    for (const [pieceID, count] of Object.entries(usedInventory)) {
      expect(setInventory[pieceID] ?? 0).toBeGreaterThanOrEqual(count)
    }
  })
})
