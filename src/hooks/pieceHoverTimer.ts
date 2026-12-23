import useBoundStore from '../store/store'
import {
  getSelectionMenuHoveredPieceID,
  setSelectionMenuHoveredPieceID,
} from '../selection/selectionMenuPointer'

const PIECE_HOVER_DELAY_MS = 50
let clearTimeoutID: ReturnType<typeof setTimeout> | null = null

export function cancelPieceHoverClear() {
  if (clearTimeoutID !== null) {
    clearTimeout(clearTimeoutID)
    clearTimeoutID = null
  }
}

export function schedulePieceHoverClear() {
  cancelPieceHoverClear()
  const hoveredPieceID = useBoundStore.getState().hoveredPieceID
  const selectionMenuPieceID = getSelectionMenuHoveredPieceID()
  if (!hoveredPieceID && !selectionMenuPieceID) return

  clearTimeoutID = setTimeout(() => {
    clearTimeoutID = null
    const state = useBoundStore.getState()
    if (hoveredPieceID && state.hoveredPieceID === hoveredPieceID) {
      state.toggleHoveredPieceID('')
    }
    if (
      selectionMenuPieceID &&
      getSelectionMenuHoveredPieceID() === selectionMenuPieceID
    ) {
      setSelectionMenuHoveredPieceID('')
    }
  }, PIECE_HOVER_DELAY_MS)
}
