import { enqueueSnackbar } from 'notistack'
import { temporal } from 'zundo'
import { create } from 'zustand'
import { nearestAllowedSymmetryCenter } from '../data/symmetryGuide'
import { LS_KEYS } from '../local-storage/keys'
import { createMapAutosave } from '../local-storage/mapAutosave'
import { safeRemove, safeSetItem } from '../local-storage/safeStorage'
import {
  createSettingsWriter,
  pickSettings,
  settingsChanged,
} from '../local-storage/settings'
import { trackStoreSubscriptions } from '../performance/performanceFlags'
import createActionLogSlice, { type ActionLogSlice } from './action-log-slice'
import createMapSlice, { type MapSlice } from './map-slice'
import createUISlice, {
  EMPTY_UNDO_SELECTION_RESTORE,
  type UISlice,
  type UndoSelectionRestoreRecord,
} from './ui-slice'
import type { SymmetryGuideSettings } from '../data/symmetryGuide'
import { UNDO_LIMIT } from './undoLimit'

export type AppState = MapSlice & UISlice & ActionLogSlice
export type AppTemporalSnapshot = Partial<Omit<AppState, 'symmetryGuide'>> & {
  symmetryGuide?: Pick<SymmetryGuideSettings, 'mapId' | 'center'>
}

let temporalHistoryWasSaved = false
let temporalHistoryWasDiscarded = false

const useBoundStore = create<AppState>()(
  trackStoreSubscriptions(
    temporal(
      (...a) => ({
        ...createMapSlice(...a),
        ...createUISlice(...a),
        ...createActionLogSlice(...a),
      }),
      // undo/redo config object
      {
        limit: UNDO_LIMIT,
        // onSave: (state) => console.log('saved', state),
        partialize: (state) => {
          return {
            boardHexes: state.boardHexes,
            boardPieces: state.boardPieces,
            hexMap: state.hexMap,
            objectiveMarkers: state.hexMap.objectiveMarkers,
            symmetryGuide: {
              mapId: state.symmetryGuide.mapId,
              center: state.symmetryGuide.center,
            },
            viewingLevel: state.viewingLevel,
          }
        },
        equality: (pastState, currentState) =>
          pastState.boardHexes === currentState.boardHexes &&
          pastState.boardPieces === currentState.boardPieces &&
          pastState.hexMap === currentState.hexMap &&
          pastState.objectiveMarkers === currentState.objectiveMarkers &&
          pastState.symmetryGuide.mapId === currentState.symmetryGuide.mapId &&
          pastState.symmetryGuide.center.q ===
            currentState.symmetryGuide.center.q &&
          pastState.symmetryGuide.center.r ===
            currentState.symmetryGuide.center.r,
        onSave: () => {
          const actions = useBoundStore.getState()
          const record =
            actions.consumePendingUndoSelectionRestore() ??
            EMPTY_UNDO_SELECTION_RESTORE
          actions.pushUndoSelectionRestore(record)
          temporalHistoryWasSaved = true
        },
      },
    ),
  ),
)

let knownPastCount = useBoundStore.temporal.getState().pastStates.length
let knownFutureCount = useBoundStore.temporal.getState().futureStates.length
let symmetryGuidePickHistoryCheckpoint:
  | {
      pastStates: AppTemporalSnapshot[]
      futureStates: AppTemporalSnapshot[]
      pendingUndoSelectionRestore: UndoSelectionRestoreRecord | null
      pendingUndoSelectionRestoreStack: UndoSelectionRestoreRecord[]
      pendingRedoSelectionRestoreStack: UndoSelectionRestoreRecord[]
    }
  | undefined

useBoundStore.temporal.subscribe((state) => {
  const pastCount = state.pastStates.length
  const futureCount = state.futureStates.length
  const actions = useBoundStore.getState()
  if (temporalHistoryWasDiscarded) {
    temporalHistoryWasDiscarded = false
  } else if (pastCount === 0 && futureCount === 0) {
    actions.clearUndoSelectionRestoreHistory()
  } else if (temporalHistoryWasSaved) {
    temporalHistoryWasSaved = false
  } else if (pastCount < knownPastCount) {
    const record =
      actions.popPendingUndoSelectionRestore() ?? EMPTY_UNDO_SELECTION_RESTORE
    actions.pushPendingRedoSelectionRestore(record)
  } else if (futureCount < knownFutureCount && pastCount > knownPastCount) {
    const record =
      actions.popPendingRedoSelectionRestore() ?? EMPTY_UNDO_SELECTION_RESTORE
    actions.pushPendingUndoSelectionRestoreFromRedo(record)
  }
  knownPastCount = pastCount
  knownFutureCount = futureCount
})

const mapAutosave = createMapAutosave(useBoundStore)
/** Saves an edit now that would otherwise wait for a quiet moment. */
export const flushMapAutosave = () => mapAutosave.flush()

useBoundStore.subscribe((state, previous) => {
  if (!previous.isPickingSymmetryCenter && state.isPickingSymmetryCenter) {
    const temporal = useBoundStore.temporal.getState()
    const selectionState = useBoundStore.getState()
    const copyRecord = (
      record: UndoSelectionRestoreRecord | null,
    ): UndoSelectionRestoreRecord | null =>
      record ? { ...record, pieceUIDs: [...record.pieceUIDs] } : null
    const copyRecords = (records: UndoSelectionRestoreRecord[]) =>
      records.map((record) => ({
        ...record,
        pieceUIDs: [...record.pieceUIDs],
      }))
    symmetryGuidePickHistoryCheckpoint = {
      pastStates: [...temporal.pastStates],
      futureStates: [...temporal.futureStates],
      pendingUndoSelectionRestore: copyRecord(
        selectionState.pendingUndoSelectionRestore,
      ),
      pendingUndoSelectionRestoreStack: copyRecords(
        selectionState.pendingUndoSelectionRestoreStack,
      ),
      pendingRedoSelectionRestoreStack: copyRecords(
        selectionState.pendingRedoSelectionRestoreStack,
      ),
    }
  }

  if (previous.isPickingSymmetryCenter && !state.isPickingSymmetryCenter) {
    symmetryGuidePickHistoryCheckpoint = undefined
  }

  const restoredGuide = state.symmetryGuide
  if (
    typeof restoredGuide.isOn !== 'boolean' ||
    typeof restoredGuide.layout !== 'string'
  ) {
    const previousGuide = previous.symmetryGuide
    useBoundStore.setState({
      symmetryGuide: {
        ...previousGuide,
        mapId: restoredGuide.mapId,
        center: nearestAllowedSymmetryCenter(
          restoredGuide.center,
          previousGuide.layout,
        ),
      },
    })
  }
})

const settingsWriter = createSettingsWriter(
  {
    setItem: (key, value) => {
      const result = safeSetItem(key, value)
      if (!result.ok && typeof enqueueSnackbar === 'function') {
        enqueueSnackbar({
          message: result.quota
            ? 'Storage is full. Your settings could not be saved.'
            : 'Your settings could not be saved locally.',
          variant: 'warning',
          preventDuplicate: true,
          key: 'settings-storage-error',
        })
      }
      return result.ok
    },
    removeItem: (key) => {
      const ok = safeRemove(key)
      if (!ok && typeof enqueueSnackbar === 'function') {
        enqueueSnackbar({
          message: 'Your settings could not be reset locally.',
          variant: 'warning',
          preventDuplicate: true,
          key: 'settings-storage-error',
        })
      }
      return ok
    },
  },
  300,
)

useBoundStore.subscribe((state, previous) => {
  if (
    typeof state.symmetryGuide.isOn !== 'boolean' ||
    typeof state.symmetryGuide.layout !== 'string'
  ) {
    return
  }
  const currentSettings = pickSettings(state)
  const previousSettings = pickSettings(previous)
  if (settingsChanged(previousSettings, currentSettings)) {
    settingsWriter.schedule(currentSettings)
  }
})

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') settingsWriter.flush()
  })
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', settingsWriter.flush)
}

export default useBoundStore

export function discardTemporalHistoryEntry(
  snapshot: AppTemporalSnapshot | undefined,
) {
  if (!snapshot) return
  const temporalState = useBoundStore.temporal.getState()
  const index = temporalState.pastStates.indexOf(snapshot)
  if (index < 0) return
  temporalHistoryWasDiscarded = true
  useBoundStore.temporal.setState({
    pastStates: temporalState.pastStates.filter(
      (_, stateIndex) => stateIndex !== index,
    ),
  })
  useBoundStore.getState().discardUndoSelectionRestoreAt(index)
}

export function setSymmetryGuideWithoutUndo(settings: SymmetryGuideSettings) {
  const temporal = useBoundStore.temporal.getState()
  temporal.pause()
  try {
    useBoundStore.getState().setSymmetryGuide(settings)
  } finally {
    temporal.resume()
  }
}

export function cancelSymmetryCenterPick() {
  const checkpoint = symmetryGuidePickHistoryCheckpoint
  const temporal = useBoundStore.temporal.getState()
  temporal.pause()
  try {
    useBoundStore.getState().cancelSymmetryCenterPick()
    if (checkpoint) {
      temporalHistoryWasDiscarded = true
      useBoundStore.temporal.setState({
        pastStates: checkpoint.pastStates,
        futureStates: checkpoint.futureStates,
      })
      useBoundStore.setState({
        pendingUndoSelectionRestore: checkpoint.pendingUndoSelectionRestore,
        pendingUndoSelectionRestoreStack:
          checkpoint.pendingUndoSelectionRestoreStack,
        pendingRedoSelectionRestoreStack:
          checkpoint.pendingRedoSelectionRestoreStack,
      })
    }
  } finally {
    temporal.resume()
  }
  symmetryGuidePickHistoryCheckpoint = undefined
}

export function saveMapPortraitWithoutUndo(portrait: string) {
  const temporal = useBoundStore.temporal.getState()
  temporal.pause()
  try {
    useBoundStore.getState().addMapPortraitBase64(portrait)
  } finally {
    temporal.resume()
  }
}
