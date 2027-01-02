import { Button } from '@/components/ui/button'
import { isEqual } from 'lodash'
import { closeSnackbar, enqueueSnackbar } from 'notistack'
import {
  type WheelRotationAccumulator,
  accumulateWheelRotation,
  getPieceWheelAction,
  initialWheelRotationAccumulator,
  shouldRotatePlacementWithWheel,
} from '../data/dragRotation'
import {
  getLaurAddonFeaturePoint,
  getLaurAddonRotationChoices,
  turnLaurAddonAim,
} from '../data/laurAddonPlacement'
import { getPieceIDForPenMode } from '../data/flatPieceSizes'
import {
  evaluatePlacementPlan,
  getPlacementPolicy,
  isPlacementBlocked,
  resolvePlacementPlan,
} from '../data/placement'
import { piecesSoFar } from '../data/pieces'
import { rotateSelectedPiecesWithWheel } from '../controls/rotateSelectedPieces'
import useBoundStore, {
  discardTemporalHistoryEntry,
  type AppTemporalSnapshot,
  type AppState,
} from '../store/store'
import { SELECT_PEN_MODE } from '../types'
import { isPlacementPenMode } from '../data/penMode'
import { hasDragRotationPress, isDragging } from './drag/dragController'

type WheelHistoryState = Pick<AppState, 'boardPieces' | 'hexMap'>

type WheelUndoGroup = {
  initialState: WheelHistoryState
  historySnapshot: AppTemporalSnapshot | undefined
  timeout: ReturnType<typeof setTimeout>
}

function isCanvasEvent(event: WheelEvent, canvas: HTMLCanvasElement) {
  return event.target instanceof Node && canvas.contains(event.target)
}

function isConflictInspectionEvent(event: WheelEvent) {
  return (
    event.target instanceof Element &&
    event.target.closest('[data-conflict-inspection-button]') !== null
  )
}

function getWheelHistoryState(state: AppState): WheelHistoryState {
  return {
    boardPieces: state.boardPieces,
    hexMap: state.hexMap,
  }
}

function hasWheelChanges(state: WheelHistoryState, current: AppState) {
  return (
    !isEqual(state.boardPieces, current.boardPieces) ||
    !isEqual(state.hexMap, current.hexMap)
  )
}

function isValidPlacement(
  state: AppState,
  pieceID: string,
  rotation: number,
  aim?: NonNullable<AppState['laurAddonAim']>,
) {
  const piece = piecesSoFar[pieceID]
  const pointerHex = state.hoveredHex
  if (!piece || !pointerHex) return false
  const policy = getPlacementPolicy(state.cameraMode, state.viewingLevel)
  const board = {
    boardHexes: state.boardHexes,
    boardPieces: state.boardPieces,
    hexMap: state.hexMap,
    setsUsed: state.hexMap.setsUsed,
  }
  const plan = resolvePlacementPlan(piece, pointerHex, rotation, board, {
    worldPoint:
      (aim && getLaurAddonFeaturePoint(pointerHex, rotation)) ??
      state.hoveredWorldPoint,
    laurAddonAim: aim ? { ...aim, over: rotation, rotation } : undefined,
    policy,
  })
  if (isPlacementBlocked(plan.resolution)) return false
  return (
    policy.mode !== 'exact' ||
    evaluatePlacementPlan(board, plan, {
      glyphsFollowLand: state.isOverlayPiecesFollowLand,
    }).status !== 'blocked'
  )
}

function hasValidPlacementRotation(
  state: AppState,
  pieceID: string,
  piece: (typeof piecesSoFar)[string],
) {
  const pointerHex = state.hoveredHex
  if (!pointerHex) return false
  const activeAim =
    state.laurAddonAim?.pieceID === pieceID &&
    state.laurAddonAim.hexID === pointerHex.id
      ? state.laurAddonAim
      : null
  const rotations =
    activeAim?.candidates ??
    getLaurAddonRotationChoices(
      piece.id,
      pointerHex,
      state.boardPieces,
      state.penModeRotation,
    )
  return rotations.some((rotation) =>
    isValidPlacement(state, pieceID, rotation, activeAim ?? undefined),
  )
}

function getNextAllowedRotation(
  rotations: readonly number[],
  currentRotation: number,
  direction: 1 | -1,
) {
  const currentIndex = rotations.indexOf(currentRotation)
  if (currentIndex >= 0) {
    return rotations[
      (currentIndex + direction + rotations.length) % rotations.length
    ]
  }
  if (direction === -1) return rotations[rotations.length - 1]
  return (
    rotations.find((rotation) => rotation > currentRotation) ?? rotations[0]
  )
}

function rotatePlacementWithWheel(direction: 1 | -1) {
  const state = useBoundStore.getState()
  const pieceID = getPieceIDForPenMode(state.penMode, state.pieceSize)
  const piece = piecesSoFar[pieceID]
  const pointerHex = state.hoveredHex
  if (!piece || !pointerHex || !shouldRotatePlacementWithWheel(piece)) {
    return false
  }
  const activeAim =
    state.laurAddonAim?.pieceID === pieceID &&
    state.laurAddonAim.hexID === pointerHex.id
      ? state.laurAddonAim
      : null
  const rotations =
    activeAim?.candidates ??
    getLaurAddonRotationChoices(
      piece.id,
      pointerHex,
      state.boardPieces,
      state.penModeRotation,
    )
  if (rotations.length < 2) return false

  let candidate = activeAim?.rotation ?? state.penModeRotation
  for (let index = 0; index < rotations.length - 1; index += 1) {
    candidate = getNextAllowedRotation(rotations, candidate, direction)
    if (isValidPlacement(state, pieceID, candidate, activeAim ?? undefined)) {
      if (activeAim) {
        state.setLaurAddonAim({ ...activeAim, rotation: candidate })
      } else {
        state.togglePenModeRotation(candidate)
      }
      return true
    }
  }
  return false
}

function showWheelRotationHint() {
  const state = useBoundStore.getState()
  if (state.isTouchFirst || state.hasDismissedScrollWheelRotationHint) return
  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad/.test(navigator.platform)
  const modifier = isMac ? 'Cmd' : 'Ctrl'
  enqueueSnackbar(
    `Scrolling rotates your piece. Hold ${modifier} to zoom. You can change this in Settings.`,
    {
      key: 'piece-wheel-rotation-hint',
      variant: 'info',
      persist: true,
      preventDuplicate: true,
      action: (snackbarKey) => (
        <div className="flex items-center gap-1">
          <Button
            variant="plain"
            onClick={() => {
              closeSnackbar(snackbarKey)
              useBoundStore.getState().dismissScrollWheelRotationHint()
            }}
          >
            Got it
          </Button>
          <Button
            variant="plain"
            onClick={() => {
              closeSnackbar(snackbarKey)
              const current = useBoundStore.getState()
              current.toggleIsScrollWheelRotatesPieces(false)
              current.dismissScrollWheelRotationHint()
            }}
          >
            Switch back
          </Button>
        </div>
      ),
    },
  )
}

export function installPieceWheelRotation(canvas: HTMLCanvasElement) {
  let wheelAccumulator: WheelRotationAccumulator =
    initialWheelRotationAccumulator
  let undoGroup: WheelUndoGroup | null = null
  let applyingWheelRotation = false

  const finishUndoGroup = (state = useBoundStore.getState()) => {
    if (!undoGroup) return
    clearTimeout(undoGroup.timeout)
    if (!hasWheelChanges(undoGroup.initialState, state)) {
      discardTemporalHistoryEntry(undoGroup.historySnapshot)
    }
    undoGroup = null
  }

  const armUndoGroupTimeout = () => {
    if (!undoGroup) return
    clearTimeout(undoGroup.timeout)
    undoGroup.timeout = setTimeout(() => finishUndoGroup(), 1500)
  }

  const unsubscribe = useBoundStore.subscribe((state, previous) => {
    if (!undoGroup || applyingWheelRotation) return
    if (
      state.boardPieces !== previous.boardPieces ||
      state.hexMap !== previous.hexMap ||
      state.selectedPieceIDs !== previous.selectedPieceIDs ||
      state.selectedObjectiveMarkerUID !== previous.selectedObjectiveMarkerUID
    ) {
      finishUndoGroup(previous)
    }
  })

  const onPointerDown = () => finishUndoGroup()
  const onKeyDown = () => finishUndoGroup()

  const onWheel = (event: WheelEvent) => {
    if (!isCanvasEvent(event, canvas) && !isConflictInspectionEvent(event))
      return
    const state = useBoundStore.getState()
    const dragging = isDragging()
    const ctrlOrMeta = event.ctrlKey || event.metaKey
    if (ctrlOrMeta) event.preventDefault()

    const pieceID = getPieceIDForPenMode(state.penMode, state.pieceSize)
    const piece = piecesSoFar[pieceID]
    const isPlacing = isPlacementPenMode(state.penMode)
    const isRotatablePlacement =
      piece !== undefined && shouldRotatePlacementWithWheel(piece)
    const action = getPieceWheelAction({
      isEnabled: state.isScrollWheelRotatesPieces,
      isMovePiecesEnabled: state.isMovePiecesEnabled,
      ctrlOrMeta,
      isDragging: dragging,
      isPlacing,
      isValidPlacement: Boolean(
        isPlacing &&
          isRotatablePlacement &&
          piece &&
          hasValidPlacementRotation(state, pieceID, piece),
      ),
      isRotatablePlacement,
      isSelectMode: state.penMode === SELECT_PEN_MODE,
      selectedPieceCount: state.selectedPieceIDs.length,
      hasSelectedObjectiveMarker: Boolean(state.selectedObjectiveMarkerUID),
    })

    if (action === 'drag' || hasDragRotationPress()) return
    if (action === 'zoom') {
      wheelAccumulator = initialWheelRotationAccumulator
      finishUndoGroup()
      return
    }

    event.preventDefault()
    event.stopPropagation()
    const result = accumulateWheelRotation(wheelAccumulator, {
      deltaY: event.deltaY,
      deltaMode: event.deltaMode,
      time: performance.now(),
      pagePixels: window.innerHeight,
    })
    wheelAccumulator = result.state
    if (result.step === 0) {
      armUndoGroupTimeout()
      return
    }

    let didRotate = false
    const beforeRotation = getWheelHistoryState(state)
    const temporal = useBoundStore.temporal.getState()
    const historyBefore = temporal.pastStates
    const lastHistoryBefore = historyBefore[historyBefore.length - 1]
    try {
      applyingWheelRotation = true
      if (action === 'place') {
        didRotate = rotatePlacementWithWheel(result.step)
      } else if (state.selectedPieceIDs.length) {
        didRotate = rotateSelectedPiecesWithWheel(result.step)
      } else if (
        state.selectedObjectiveMarkerUID &&
        state.penMode === SELECT_PEN_MODE
      ) {
        const marker = state.hexMap.objectiveMarkers?.find(
          (item) => item.uid === state.selectedObjectiveMarkerUID,
        )
        if (marker) {
          state.updateObjectiveMarker(marker.uid, {
            rotation: ((marker.rotation + result.step + 6) % 6) as
              | 0
              | 1
              | 2
              | 3
              | 4
              | 5,
          })
          didRotate = true
        }
      }
    } finally {
      applyingWheelRotation = false
    }

    if (didRotate) {
      const historyAfter = useBoundStore.temporal.getState().pastStates
      const historySnapshot = historyAfter[historyAfter.length - 1]
      const createdHistoryEntry =
        historySnapshot !== undefined &&
        (historyAfter.length > historyBefore.length ||
          historySnapshot !== lastHistoryBefore)
      if (createdHistoryEntry) {
        if (undoGroup?.historySnapshot) {
          discardTemporalHistoryEntry(historySnapshot)
        } else {
          undoGroup = {
            initialState: undoGroup?.initialState ?? beforeRotation,
            historySnapshot,
            timeout:
              undoGroup?.timeout ?? setTimeout(() => finishUndoGroup(), 1500),
          }
        }
      }
      if (
        undoGroup &&
        !hasWheelChanges(undoGroup.initialState, useBoundStore.getState())
      ) {
        discardTemporalHistoryEntry(undoGroup.historySnapshot)
        undoGroup.historySnapshot = undefined
      }
      showWheelRotationHint()
    }
    armUndoGroupTimeout()
  }

  canvas.ownerDocument.defaultView?.addEventListener(
    'pointerdown',
    onPointerDown,
    true,
  )
  canvas.ownerDocument.defaultView?.addEventListener('keydown', onKeyDown, true)
  canvas.ownerDocument.defaultView?.addEventListener('wheel', onWheel, {
    capture: true,
    passive: false,
  })

  return () => {
    canvas.ownerDocument.defaultView?.removeEventListener(
      'pointerdown',
      onPointerDown,
      true,
    )
    canvas.ownerDocument.defaultView?.removeEventListener(
      'keydown',
      onKeyDown,
      true,
    )
    canvas.ownerDocument.defaultView?.removeEventListener(
      'wheel',
      onWheel,
      true,
    )
    unsubscribe()
    finishUndoGroup()
  }
}
