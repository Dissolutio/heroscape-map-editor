import { pickerFamilyNames } from '../../data/buildPickerFamilies'
import { MAP_MARKS } from './familyNames'
import type { DockStock } from './useDockStock'

/**
 * Every kind of piece on offer, for the layouts without categories. Of the map
 * marks only start zones: there are too many glyphs, and they look the same.
 */
export const allPieceGroups = (stock: DockStock) =>
  pickerFamilyNames.flatMap((family) =>
    stock
      .groupsForFamily(family)
      .filter(
        (group) => family !== MAP_MARKS || group.heading === 'Start zones',
      ),
  )
