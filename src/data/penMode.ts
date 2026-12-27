import { PICK_PEN_MODE, SELECT_PEN_MODE } from '../types'
import { OBJECTIVE_MARKER_PEN_MODE } from './objectiveMarkers'

const nonPaintingPenModes = new Set([
  SELECT_PEN_MODE,
  PICK_PEN_MODE,
  OBJECTIVE_MARKER_PEN_MODE,
])

export const isPlacementPenMode = (mode: string) =>
  !nonPaintingPenModes.has(mode)

export const isPaintingPenMode = (mode: string) =>
  mode !== SELECT_PEN_MODE && mode !== PICK_PEN_MODE

/** Paint mode outlasts a trip to the map to pick a piece. */
export const isPaintOn = (state: {
  penMode: string
  resumePaintAfterPick: boolean
}) =>
  state.penMode === PICK_PEN_MODE
    ? state.resumePaintAfterPick
    : isPaintingPenMode(state.penMode)
