import { OBJECTIVE_MARKER_PEN_MODE } from '../../data/objectiveMarkers'
import { piecesSoFar } from '../../data/pieces'
import useBoundStore from '../../store/store'
import { PICK_PEN_MODE, SELECT_PEN_MODE } from '../../types'

/** Make a piece the Active Piece, and paint with it if asked to. */
export function choosePiece(
  id: string,
  paint: boolean,
  preservePieceCategorySize = false,
) {
  // A marker is set up before it is placed, so its pen stays on.
  if (id === OBJECTIVE_MARKER_PEN_MODE) {
    const state = useBoundStore.getState()
    if (state.penMode !== id) state.togglePenMode(id)
    return
  }
  const piece = piecesSoFar[id]
  useBoundStore.getState().togglePenMode(piece?.landPrefix ?? id, {
    preferredSize: piece?.variantOrder ?? piece?.size,
    preservePieceCategorySize,
  })
  if (!paint) useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)
}

/** Paint with the Active Piece again, leaving any selection alone. */
export function resumePainting() {
  const state = useBoundStore.getState()
  state.togglePenMode(state.lastPenMode, {
    preferredSize: state.lastPenSize,
    preserveSelection: true,
  })
}

/** Leave Pick mode, whether or not a piece was picked. */
export function endPick() {
  const state = useBoundStore.getState()
  if (!state.resumePaintAfterPick) state.togglePenMode(SELECT_PEN_MODE)
  else if (state.penMode === PICK_PEN_MODE) resumePainting()
}
