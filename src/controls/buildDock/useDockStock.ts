import { buildPickerGroups } from '../../data/buildPickerFamilies'
import {
  countPiecesUsedOnMap,
  reconcileLaurLegacyToStackableUsage,
} from '../../inventory/laurInventoryReconcile'
import useBoundStore from '../../store/store'
import {
  getAvailableLandPrefixesForInventory,
  getEffectiveTerrainConstraintInventory,
  hasActiveTerrainConstraints,
} from '../../utils/terrain-constraints'
import { isPickerModeAvailable } from '../piecePickerOptions'

/** What the map's terrain sets allow, the same for every dock layout. */
export function useDockStock() {
  const setsUsed = useBoundStore((s) => s.hexMap.setsUsed)
  const terrainConstraintSource = useBoundStore(
    (s) => s.terrainConstraintSource,
  )
  const customConstraintInventory = useBoundStore(
    (s) => s.customConstraintInventory,
  )
  const customConstraintInventoryFileName = useBoundStore(
    (s) => s.customConstraintInventoryFileName,
  )
  const userPieceInventory = useBoundStore((s) => s.userPieceInventory)
  const includeVC = useBoundStore((s) => s.includeVCContent)
  const board = useBoundStore((s) => s.boardPieces)
  const inventory = getEffectiveTerrainConstraintInventory({
    setsUsed,
    terrainConstraintSource,
    customConstraintInventory,
    userPieceInventory,
  })
  const constrained = hasActiveTerrainConstraints({
    setsUsed,
    terrainConstraintSource,
    customConstraintInventoryFileName,
  })
  const used = constrained
    ? reconcileLaurLegacyToStackableUsage({
        availableInventory: inventory,
        usedInventory: countPiecesUsedOnMap(board, setsUsed),
      }).reconciledUsedInventory
    : {}
  const land = getAvailableLandPrefixesForInventory(inventory)
  const ids = new Set(
    buildPickerGroups
      .flatMap((group) => group.ids)
      .filter((id) =>
        isPickerModeAvailable(id, {
          inventory,
          constrained,
          land,
          includeVC,
          current: '',
        }),
      ),
  )
  /** How many are left, or nothing where there is no limit. */
  const left = (id: string) =>
    constrained && inventory[id] !== undefined
      ? Math.max(0, inventory[id] - (used[id] ?? 0))
      : undefined
  const groupsForFamily = (family: string) =>
    buildPickerGroups
      .filter((group) => group.family === family)
      .map((group) => ({
        ...group,
        ids: group.ids.filter((id) => ids.has(id)),
      }))
      .filter((group) => group.ids.length > 0)
  return { ids, left, groupsForFamily }
}

export type DockStock = ReturnType<typeof useDockStock>
