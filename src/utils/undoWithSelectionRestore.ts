import { filterVisiblePieceIDs } from '../data/startZoneVisibility'
import useBoundStore from '../store/store'
import { getAddedPieces } from './addedPieces'
import type { UndoSelectionRestoreRecord } from '../store/ui-slice'

export function undoWithSelectionRestore() {
  const temporalState = useBoundStore.temporal.getState()
  const canUndo = temporalState.pastStates.length > 0
  const before = useBoundStore.getState()

  temporalState.undo()
  useBoundStore.getState().recomputeConflicts()
  useBoundStore.getState().setPiecePreviews(null)
  useBoundStore.getState().setRotationPivot(null)

  if (canUndo) {
    const record = useBoundStore.getState().peekPendingRedoSelectionRestore()
    if (record) restoreTouchedSelection(record)
    useBoundStore.getState().recordUndoActionLog()
    flyChangedPieces(before)
  }
}

/** Undo and redo fly pieces out of the dock, or back to it (useDockReturn). */
function flyChangedPieces(before: ReturnType<typeof useBoundStore.getState>) {
  if (typeof window === 'undefined') return
  const after = useBoundStore.getState()
  for (const [name, pieces] of [
    ['dock-leave', getAddedPieces(before, after)],
    ['dock-recall', getAddedPieces(after, before)],
  ] as const) {
    if (pieces.length)
      window.dispatchEvent(new CustomEvent(name, { detail: pieces }))
  }
}

export function redoWithSelectionRestore() {
  const temporalState = useBoundStore.temporal.getState()
  const canRedo = temporalState.futureStates.length > 0
  const before = useBoundStore.getState()

  temporalState.redo()
  useBoundStore.getState().recomputeConflicts()
  useBoundStore.getState().setPiecePreviews(null)
  useBoundStore.getState().setRotationPivot(null)

  if (canRedo) {
    const record = useBoundStore.getState().peekPendingUndoSelectionRestore()
    if (record) restoreTouchedSelection(record)
    useBoundStore.getState().recordRedoActionLog()
    flyChangedPieces(before)
  }
}

function restoreTouchedSelection(record: UndoSelectionRestoreRecord) {
  if (record.skipSelectionRestore) return
  const state = useBoundStore.getState()
  const markerExists =
    record.objectiveMarkerUID &&
    state.hexMap.objectiveMarkers?.some(
      (marker) => marker.uid === record.objectiveMarkerUID,
    )
  const pieceUIDs = markerExists
    ? []
    : filterVisiblePieceIDs(
        record.pieceUIDs.filter((uid) =>
          state.boardPieces.some((piece) => piece.uid === uid),
        ),
        state.boardPieces,
        state.isShowStartZones,
        state.isShowGlyphs,
      )
  const selectedMarkerUID =
    markerExists &&
    state.isShowObjectiveMarkers &&
    record.restoreObjectiveMarkerSelection !== false
      ? record.objectiveMarkerUID
      : null

  useBoundStore.setState({
    selectedPieceIDs: pieceUIDs,
    selectedObjectiveMarkerUID: selectedMarkerUID,
    rotationPivot: null,
  })
}
