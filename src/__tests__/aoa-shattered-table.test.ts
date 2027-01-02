import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { convertMapShape } from '../data/convertMapShape'
import { aoa1PieceSet } from '../data/inventories'
import { computeConflictedPieceUIDs } from '../data/rebuildBoardState'
import type { BoardPiece, HexMap } from '../types'
import { getSetConstrainedInventory } from '../utils/terrain-constraints'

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
  boardPieces: BoardPiece[]
}

const withoutUID = ({ uid: _uid, ...piece }: BoardPiece) => piece

describe('default Age of Annihilation map', () => {
  it('is infinite, for one Age of Annihilation set', () => {
    expect(mapData.hexMap).toMatchObject({ shape: 'infinite', setsUsed: ['C'] })
    expect(getSetConstrainedInventory(['C'])).toMatchObject(aoa1PieceSet)
  })

  it('keeps its pieces when converted', () => {
    const converted = convertMapShape(
      { ...mapData.hexMap, shape: 'rectangle' },
      mapData.boardPieces,
      'infinite',
    )
    if (!converted.ok) throw new Error('Expected map conversion to succeed')
    expect(converted.hexMap).toEqual(mapData.hexMap)
    expect(converted.boardPieces.map(withoutUID)).toEqual(
      mapData.boardPieces.map(withoutUID),
    )
  })

  it('loads whole, without conflicts, and uses no more than the set holds', () => {
    const loaded = buildupJsonFileMap(mapData.boardPieces, mapData.hexMap)
    expect(loaded.droppedPieces).toEqual([])
    expect(loaded.boardPieces).toHaveLength(70)
    expect(computeConflictedPieceUIDs(loaded.boardPieces)).toEqual([])

    const set: Record<string, number> = aoa1PieceSet
    const used: Record<string, number> = {}
    for (const { inventoryID } of loaded.boardPieces)
      used[inventoryID] = (used[inventoryID] ?? 0) + 1
    const tooMany = Object.keys(used).filter((id) => used[id] > (set[id] ?? 0))
    expect(tooMany).toEqual([])
  })
})
