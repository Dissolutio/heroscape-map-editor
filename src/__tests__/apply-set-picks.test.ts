import { describe, expect, it } from 'vitest'
import { terrainSetsByShortID } from '../data/terrainSets'
import { applySetPicks } from '../inventory/applySetPicks'
import { blankPieceInventory } from '../inventory/blankInventory'

const set = Object.values(terrainSetsByShortID)[0]
const [pieceID, count] = Object.entries(set.inventory).find(
  ([, n]) => (n ?? 0) > 0,
) as [string, number]

describe('applying set picks to the personal inventory', () => {
  it('adds and removes each copy of a set, keeping hand adjustments', () => {
    const start = { ...blankPieceInventory, [pieceID]: 1 }
    const two = applySetPicks(start, [], [set.id, set.id])
    expect(two[pieceID]).toBe(1 + 2 * count)
    expect(applySetPicks(two, [set.id, set.id], [set.id])[pieceID]).toBe(
      1 + count,
    )
    expect(applySetPicks(two, [set.id, set.id], [])[pieceID]).toBe(1)
  })

  it('never goes below zero', () => {
    const result = applySetPicks(blankPieceInventory, [set.id], [])
    expect(result[pieceID]).toBe(0)
  })
})
