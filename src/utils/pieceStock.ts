import {
  countPiecesUsedOnMap,
  reconcileLaurLegacyToStackableUsage,
} from '../inventory/laurInventoryReconcile'
import type { AppState } from '../store/store'
import {
  getEffectiveTerrainConstraintInventory,
  hasActiveTerrainConstraints,
} from './terrain-constraints'

/**
 * How many of a piece the map's terrain limit still allows, or nothing where
 * there is no limit. The same count as in the build dock.
 */
export function getPiecesLeft(
  state: Pick<
    AppState,
    | 'hexMap'
    | 'boardPieces'
    | 'terrainConstraintSource'
    | 'customConstraintInventory'
    | 'customConstraintInventoryFileName'
    | 'userPieceInventory'
  >,
  id: string,
): number | undefined {
  const setsUsed = state.hexMap.setsUsed
  const limits = { ...state, setsUsed }
  if (!hasActiveTerrainConstraints(limits)) return undefined
  const availableInventory = getEffectiveTerrainConstraintInventory(limits)
  if (availableInventory[id] === undefined) return undefined
  const { reconciledUsedInventory } = reconcileLaurLegacyToStackableUsage({
    availableInventory,
    usedInventory: countPiecesUsedOnMap(state.boardPieces, setsUsed),
  })
  return Math.max(
    0,
    availableInventory[id] - (reconciledUsedInventory[id] ?? 0),
  )
}
