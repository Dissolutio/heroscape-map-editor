import { terrainSetsByShortID } from '../data/terrainSets'
import type { PieceInventory } from '../types'
import { getTerrainSetCounts } from '../utils/terrain-set-picker'

/**
 * Adds and removes the pieces of the sets that changed between two lists of
 * picks. Counts adjusted by hand are kept, and never go below zero.
 */
export function applySetPicks(
  inventory: PieceInventory,
  previousSets: readonly string[],
  nextSets: readonly string[],
): PieceInventory {
  const previous = getTerrainSetCounts(previousSets)
  const next = getTerrainSetCounts(nextSets)
  const result: PieceInventory = { ...inventory }

  for (const setID of new Set([...previousSets, ...nextSets])) {
    const change = (next[setID] ?? 0) - (previous[setID] ?? 0)
    const set = terrainSetsByShortID[setID as keyof typeof terrainSetsByShortID]
    if (!change || !set) continue
    for (const [pieceID, count] of Object.entries(set.inventory)) {
      result[pieceID] = Math.max(
        0,
        (result[pieceID] ?? 0) + change * (count ?? 0),
      )
    }
  }
  return result
}
