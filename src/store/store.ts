import {
  finishPendingTurn,
  getPendingTurn,
  isCommittingTurn,
} from '../controls/pendingTurn'
import { enqueueSnackbar } from 'notistack'
import { temporal } from 'zundo'
import { create } from 'zustand'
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
} from './ui-slice'

export type AppState = MapSlice & UISlice & ActionLogSlice

let temporalHistoryWasSaved = false
let temporalHistoryWasDiscarded = false

const useBoundStore = create<AppState>()(
  trackStoreSubscriptions(
    temporal(
      (...a) => {
        const map = createMapSlice(...a)
        const ui = createUISlice(...a)
        const state = { ...map, ...ui, ...createActionLogSlice(...a) }
        const commands = new Set([
          ...Object.keys(map).filter(
            (key) => typeof map[key as keyof typeof map] === 'function',
          ),
          'toggleSelectedPieceID',
          'setSelectedPieceIDs',
          'setSelectedObjectiveMarkerUID',
          'setRotationPivot',
          'togglePenMode',
          'toggleLastPenMode',
          'setDragState',
          'setCameraMode',
          'toggleIs2DOpen',
          'toggleIsPdfOpen',
          'toggleIsTakingPicture',
          'toggleCurrentDialog',
          'toggleViewingLevel',
          'toggleIsShowStartZones',
          'toggleIsShowGlyphs',
          'toggleIsOverlayPiecesFollowLand',
        ])
        for (const key of commands) {
          const command = state[key as keyof AppState]
          if (typeof command !== 'function') continue
          Object.assign(state, {
            [key]: (...args: unknown[]) => {
              finishPendingTurn()
              return (command as (...args: unknown[]) => unknown)(...args)
            },
          })
        }
        return state
      },
      // undo/redo config object
      {
        limit: 30,
        // onSave: (state) => console.log('saved', state),
        partialize: (state) => {
          return {
            boardHexes: state.boardHexes,
            boardPieces: state.boardPieces,
            hexMap: state.hexMap,
            objectiveMarkers: state.hexMap.objectiveMarkers,
            viewingLevel: state.viewingLevel,
          }
        },
        equality: (pastState, currentState) =>
          pastState.boardHexes === currentState.boardHexes &&
          pastState.boardPieces === currentState.boardPieces &&
          pastState.hexMap === currentState.hexMap &&
          pastState.objectiveMarkers === currentState.objectiveMarkers,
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

// Direct state replacement is unexpected input, not a command against the old
// board. Validate the pending snapshot before any rendering subscriber sees it.
useBoundStore.subscribe(() => {
  if (!isCommittingTurn()) getPendingTurn()
})

for (const key of ['undo', 'redo'] as const) {
  const command = useBoundStore.temporal.getState()[key]
  useBoundStore.temporal.setState({
    [key]: (...args: Parameters<typeof command>) => {
      finishPendingTurn()
      command(...args)
    },
  })
}

let knownPastCount = useBoundStore.temporal.getState().pastStates.length
let knownFutureCount = useBoundStore.temporal.getState().futureStates.length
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

createMapAutosave(useBoundStore)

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
  const currentSettings = pickSettings(state)
  const previousSettings = pickSettings(previous)
  if (settingsChanged(previousSettings, currentSettings)) {
    settingsWriter.schedule(currentSettings)
  }
})

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      finishPendingTurn()
      settingsWriter.flush()
    }
  })
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    finishPendingTurn()
    settingsWriter.flush()
  })
}

export default useBoundStore

export function discardTemporalHistoryEntry(
  snapshot: Partial<AppState> | undefined,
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

export function saveMapPortraitWithoutUndo(portrait: string) {
  const temporal = useBoundStore.temporal.getState()
  temporal.pause()
  try {
    useBoundStore.getState().addMapPortraitBase64(portrait)
  } finally {
    temporal.resume()
  }
}

/** Read a board snapshot for saving, sharing or exporting after the turn. */
export function readCommittedState() {
  finishPendingTurn()
  return useBoundStore.getState()
}
