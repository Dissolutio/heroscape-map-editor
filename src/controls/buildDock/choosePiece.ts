import { OBJECTIVE_MARKER_PEN_MODE } from '../../data/objectiveMarkers'
import { piecesSoFar } from '../../data/pieces'
import useBoundStore from '../../store/store'
import { SELECT_PEN_MODE } from '../../types'

/** Make a piece the Active Piece, and paint with it if asked to. */
export function choosePiece(id: string, paint: boolean) {
  // A marker is set up before it is placed, so its pen stays on.
  if (id === OBJECTIVE_MARKER_PEN_MODE) {
    const state = useBoundStore.getState()
    if (state.penMode !== id) state.togglePenMode(id)
    return
  }
  const piece = piecesSoFar[id]
  useBoundStore.getState().togglePenMode(piece?.landPrefix ?? id, {
    preferredSize: piece?.variantOrder ?? piece?.size,
  })
  if (!paint) useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)
}
