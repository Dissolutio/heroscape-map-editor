import { penModeLabel, pickerGlyphs } from '../../data/buildPickerFamilies'
import { Pieces } from '../../types'

const dockLabelOverrides: Record<string, string> = {
  [Pieces.snowTree10]: 'Snow Evergreen (10)',
  [Pieces.snowTree12]: 'Snow Evergreen (12)',
  [Pieces.marvelNoUpperBroken]: 'Warehouse: No Upper, No Wall',
  [Pieces.castleArchNoDoor]: 'Doorway (no door)',
}

export function dockLabel(id: string) {
  return (
    dockLabelOverrides[id] ?? pickerGlyphs.get(id)?.name ?? penModeLabel(id)
  )
}

/** For the desktop's narrower tiles. Hover and screen readers say it all. */
const shortNames: Record<string, string> = {
  [Pieces.tree415]: 'Large Evergreen (15)',
  [Pieces.laurWallShortStackable]: 'Short Wall (Stackable)',
  [Pieces.laurWallLongStackable]: 'Long Wall (Stackable)',
  [Pieces.marvelNoUpper]: 'Warehouse: No Upper Floor',
}

export function shortDockLabel(id: string) {
  return shortNames[id] ?? dockLabel(id)
}
