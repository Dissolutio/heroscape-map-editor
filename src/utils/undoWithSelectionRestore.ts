import { filterVisiblePieceIDs } from '../data/startZoneVisibility'
import useBoundStore from '../store/store'
import { getRestoredPieces } from './restoredPieces'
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
    // They fly back out of the dock (see useDockReturn)
    const restored = getRestoredPieces(before, useBoundStore.getState())
    if (restored.length && typeof window !== 'undefined')
      window.dispatchEvent(new CustomEvent('dock-leave', { detail: restored }))
  }
}

export function redoWithSelectionRestore() {
  const temporalState = useBoundStore.temporal.getState()
  const canRedo = temporalState.futureStates.length > 0

  temporalState.redo()
  useBoundStore.getState().recomputeConflicts()
  useBoundStore.getState().setPiecePreviews(null)
  useBoundStore.getState().setRotationPivot(null)

  if (canRedo) {
    const record = useBoundStore.getState().peekPendingUndoSelectionRestore()
    if (record) restoreTouchedSelection(record)
    useBoundStore.getState().recordRedoActionLog()
  }
}

function restoreTouchedSelection(record: UndoSelectionRestoreRecord) {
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
