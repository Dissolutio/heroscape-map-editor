import { terrainSetsByShortID } from '../data/terrainSets'
import { getSortedTerrainSets } from './terrain-set-utils'
import type { TerrainConstraintSource } from '../types'

export type TerrainSetCounts = Record<string, number>
export type TerrainSetPickerGroup =
  'masterSets' | 'battleBoxes' | 'terrainExpansions' | 'kitsAndPromos'

export const getTerrainSetCounts = (
  setsUsed: readonly string[],
): TerrainSetCounts =>
  setsUsed.reduce<TerrainSetCounts>((counts, setID) => {
    counts[setID] = (counts[setID] ?? 0) + 1
    return counts
  }, {})

export const getTerrainSetsUsed = (counts: TerrainSetCounts): string[] =>
  getSortedTerrainSets().flatMap((set) =>
    Array.from(
      { length: Math.max(0, Math.floor(counts[set.id] ?? 0)) },
      () => set.id,
    ),
  )

export const getTerrainSetPickerGroup = (
  set: (typeof terrainSetsByShortID)[keyof typeof terrainSetsByShortID],
): TerrainSetPickerGroup => {
  if ('isKitOrPromo' in set && set.isKitOrPromo) return 'kitsAndPromos'
  if (set.setType === 'Master Set') return 'masterSets'
  if (set.setType === 'Battle Box') return 'battleBoxes'
  return 'terrainExpansions'
}

/**
 * Without an inventory chosen, a map's own sets set the limits. That also goes
 * for a map without sets, which has none: the choice is saved for every map, so
 * 'none' would switch off the limits of the next one.
 */
export const getTerrainConstraintSourceForPicker = (
  source: TerrainConstraintSource,
): TerrainConstraintSource => (source === 'none' ? 'setsUsed' : source)

/** The picked sets as one line, such as "Lands of Valhalla × 2, Forests". */
export const describeTerrainSets = (setsUsed: readonly string[]): string =>
  Object.entries(getTerrainSetCounts(setsUsed))
    .map(([setID, count]) => {
      const name =
        terrainSetsByShortID[setID as keyof typeof terrainSetsByShortID]
          ?.name ?? setID
      return count > 1 ? `${name} × ${count}` : name
    })
    .join(', ')
