import { landNames, penModeLabel } from '../data/buildPickerFamilies'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkerConstants'
import { isPieceOfferedForVC } from '../data/vcContent'
import { PiecePrefixes, type PieceInventory } from '../types'
import { isPenModePieceAvailable } from '../utils/terrain-constraints'

export function addRecentPiece(recent: string[], mode: string) {
  return [mode, ...recent.filter((id) => id !== mode)].slice(0, 4)
}

export function matchesPieceSearch(mode: string, query: string) {
  return penModeLabel(mode).toLowerCase().includes(query.trim().toLowerCase())
}

export function isPickerModeAvailable(
  mode: string,
  {
    inventory,
    constrained,
    land,
    includeVC,
    current,
  }: {
    inventory: PieceInventory
    constrained: boolean
    land: Set<string>
    includeVC: boolean
    current: string
  },
) {
  if (mode === current) return true
  if (!isPieceOfferedForVC(mode, includeVC)) return false
  if (
    mode === OBJECTIVE_MARKER_PEN_MODE ||
    mode.startsWith(PiecePrefixes.startZone) ||
    mode.startsWith(PiecePrefixes.glyph)
  )
    return true
  return mode in landNames
    ? !constrained || land.has(mode)
    : isPenModePieceAvailable(mode, inventory, constrained)
}
