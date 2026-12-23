import { describe, expect, it } from 'vitest'
import { terrainSetsByShortID } from '../data/terrainSets'
import {
  getTerrainConstraintSourceForPicker,
  getTerrainSetCounts,
  getTerrainSetPickerGroup,
  getTerrainSetsUsed,
} from '../utils/terrain-set-picker'

describe('terrain set picker data', () => {
  it('converts between picked set copies and counts', () => {
    const counts = getTerrainSetCounts(['C', 'FF', 'C'])

    expect(counts).toEqual({ C: 2, FF: 1 })
    expect(getTerrainSetCounts(getTerrainSetsUsed(counts))).toEqual(counts)
  })

  it('uses the correct constraint source for the current picks', () => {
    expect(getTerrainConstraintSourceForPicker('setsUsed', [])).toBe('none')
    expect(getTerrainConstraintSourceForPicker('none', ['C'])).toBe('setsUsed')
    expect(
      getTerrainConstraintSourceForPicker('personalInventory', ['C']),
    ).toBe('personalInventory')
    expect(getTerrainConstraintSourceForPicker('inventoryFile', ['C'])).toBe(
      'inventoryFile',
    )
  })

  it('places every terrain set in exactly one picker group', () => {
    const sets = Object.values(terrainSetsByShortID)
    const groupedIDs = sets.reduce<Record<string, string[]>>((groups, set) => {
      const group = getTerrainSetPickerGroup(set)
      groups[group] = [...(groups[group] ?? []), set.id]
      return groups
    }, {})
    const allGroupedIDs = Object.values(groupedIDs).flat()

    expect(allGroupedIDs).toHaveLength(sets.length)
    expect(new Set(allGroupedIDs).size).toBe(sets.length)
    expect(allGroupedIDs.sort()).toEqual(sets.map((set) => set.id).sort())
    expect(
      sets
        .filter((set) => getTerrainSetPickerGroup(set) === 'kitsAndPromos')
        .map((set) => set.id),
    ).toEqual(['A', 'B', 'DD', 'EE'])
  })
})
