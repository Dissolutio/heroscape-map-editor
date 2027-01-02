import { useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { buildPickerGroups } from '../../data/buildPickerFamilies'
import {
  countPiecesUsedOnMap,
  reconcileLaurLegacyToStackableUsage,
} from '../../inventory/laurInventoryReconcile'
import useBoundStore, { type AppState } from '../../store/store'
import {
  getAvailableLandPrefixesForInventory,
  getEffectiveTerrainConstraintInventory,
  hasActiveTerrainConstraints,
} from '../../utils/terrain-constraints'
import { isPickerModeAvailable } from '../piecePickerOptions'

/** Whether the map is limited to terrain sets, or to someone's own pieces. */
export const useIsTerrainLimited = () =>
  useBoundStore((s) =>
    hasActiveTerrainConstraints({
      setsUsed: s.hexMap.setsUsed,
      terrainConstraintSource: s.terrainConstraintSource,
      customConstraintInventoryFileName: s.customConstraintInventoryFileName,
    }),
  )

/** What the map's terrain sets allow, the same for every dock layout. */
export function useDockStock() {
  const setsUsed = useBoundStore((s) => s.hexMap.setsUsed)
  const terrainConstraintSource = useBoundStore(
    (s) => s.terrainConstraintSource,
  )
  const customConstraintInventory = useBoundStore(
    (s) => s.customConstraintInventory,
  )
  const userPieceInventory = useBoundStore((s) => s.userPieceInventory)
  const includeVC = useBoundStore((s) => s.includeVCContent)
  const inventory = getEffectiveTerrainConstraintInventory({
    setsUsed,
    terrainConstraintSource,
    customConstraintInventory,
    userPieceInventory,
  })
  const constrained = useIsTerrainLimited()
  // Selected as counts, so that moving a piece does not redraw the dock.
  const usedOnMap = useBoundStore(
    useShallow(
      useMemo(() => {
        let pieces: AppState['boardPieces'] | undefined
        let counts: Record<string, number> = {}
        return (s: AppState) => {
          if (constrained && s.boardPieces !== pieces) {
            pieces = s.boardPieces
            counts = countPiecesUsedOnMap(pieces, setsUsed)
          }
          return counts
        }
      }, [constrained, setsUsed]),
    ),
  )
  const used = constrained
    ? reconcileLaurLegacyToStackableUsage({
        availableInventory: inventory,
        usedInventory: usedOnMap,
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
  return { ids, left, groupsForFamily, constrained }
}

export type DockStock = ReturnType<typeof useDockStock>
