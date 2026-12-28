import { create } from 'zustand'
import useBoundStore from '../store/store'

/**
 * Right after a piece is placed, the pointer still rests on the hex it was
 * placed on. A preview there would only say that it conflicts with the piece
 * that was just placed, so it stays away until something changes.
 */
export type PlacementRest = Pick<
  ReturnType<typeof useBoundStore.getState>,
  | 'hoveredHex'
  | 'boardPieces'
  | 'penMode'
  | 'pieceSize'
  | 'penModeRotation'
  | 'viewingLevel'
  | 'cameraMode'
>

type RestState = { rest: PlacementRest | null }

export const usePlacementRest = create<RestState>(() => ({ rest: null }))

export function startPlacementRest() {
  const {
    hoveredHex,
    boardPieces,
    penMode,
    pieceSize,
    penModeRotation,
    viewingLevel,
    cameraMode,
  } = useBoundStore.getState()
  usePlacementRest.setState({
    rest: {
      hoveredHex,
      boardPieces,
      penMode,
      pieceSize,
      penModeRotation,
      viewingLevel,
      cameraMode,
    },
  })
}

export function endPlacementRest(rest: PlacementRest) {
  if (usePlacementRest.getState().rest === rest)
    usePlacementRest.setState({ rest: null })
}

/** True while nothing changed since the last piece was placed. */
export function isPlacementResting(
  rest: PlacementRest | null,
  now: PlacementRest,
): boolean {
  if (!rest) return false
  // In 3D the hover moves on to the new piece's top (useRefreshHoverAfterPlacement).
  // In 2D the pen stays on its level, so there is nothing to show on this hex.
  const isSameHover =
    now.cameraMode === 'birdsEye'
      ? rest.hoveredHex?.q === now.hoveredHex?.q &&
        rest.hoveredHex?.r === now.hoveredHex?.r
      : rest.hoveredHex === now.hoveredHex
  return (
    isSameHover &&
    rest.boardPieces === now.boardPieces &&
    rest.penMode === now.penMode &&
    rest.pieceSize === now.pieceSize &&
    rest.penModeRotation === now.penModeRotation &&
    rest.viewingLevel === now.viewingLevel &&
    rest.cameraMode === now.cameraMode
  )
}
