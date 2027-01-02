import {
  doubleTap,
  flickDown,
  sample,
  visitHex,
  type Tap,
  type Sample,
} from '../../data/buildGestures'
import { getPlacementPreviewState } from '../../data/placementPreview'
import {
  getLaurAddonAim,
  getLaurAddonOpenRotations,
  getLaurAddonRotationChoices,
  turnLaurAddonAim,
  type LaurAddonAim,
} from '../../data/laurAddonPlacement'
import { isPortAddonPieceID } from '../../data/portPieces'
import { placeFromGesture, warnNoPiecesLeft } from '../mapDisplayClickHandler'
import {
  aimBattlementEdge,
  getBattlementOuterEdges,
  getBattlementStrokePath,
  paintBattlementStrokeEdge,
} from '../../data/battlementPlacement'
import { getPieceIDForPenMode } from '../../data/flatPieceSizes'
import { getShipDeckSectionAtPointer } from '../../data/shipDeck'
import type { CameraControls } from '@react-three/drei'
import type { RootState, ThreeEvent } from '@react-three/fiber'
import { enqueueSnackbar } from 'notistack'
import type React from 'react'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import {
  type DragCancelReason,
  type DragEvent,
  type DragState,
  type DragTarget,
  type DropDecision,
  decideDrop,
  dragReducer,
  evaluateDragTarget,
  getDropPointerHex,
  getDragPreview,
  getDragTargetKey,
  getDraggableSelectionGroup,
  getGrabOffset,
  initialDragState,
  includeExactSeatedDragMembers,
  isDraggablePiece,
  shouldSwallowRelease,
  worldToCube,
} from '../../data/dragMove'
import { getPaintRotation, isVoidMatPieceID } from '../../data/voidMat'
import {
  WHEEL_ROTATION_COOLDOWN_MS,
  accumulateWheelRotation,
  getLadderSectorRotation,
  initialWheelRotationAccumulator,
  normalizeRotationSteps,
  rotateDragMembers,
  shortestRotationSteps,
  shouldRotateDragWithWheel,
  shouldShowWheelHint,
} from '../../data/dragRotation'
import { type EdgeAim, getHexEdgeMidpoint } from '../../data/edgeAim'
import {
  getBattlementAim,
  getFortressBannerEdge,
} from '../../data/fortressBannerAim'
import {
  findNearestFittingTableHex,
  footprintTouchesTableEdge,
} from '../../data/dragBoundary'
import { mapTableHexes } from '../../data/fitMapToPieces'
import { piecesSoFar } from '../../data/pieces'
import { getPieceDisplayedLevel } from '../../data/placementLevels'
import {
  getPlacementPolicy,
  isPlacementBlocked,
  type PlacementPolicy,
} from '../../data/placement'
import { getPiecesLeft } from '../../utils/pieceStock'
import {
  GLYPHS_HIDDEN_MESSAGE,
  START_ZONES_HIDDEN_MESSAGE,
  isGlyphBoardPiece,
  isStartZoneBoardPiece,
} from '../../data/startZoneVisibility'
import { isSolidTerrainHex } from '../../utils/board-utils'
import {
  startTouchDragPan,
  stopTouchDragPan,
  updateTouchDragPan,
} from './touchDragPan'
import {
  finishPerformanceTiming,
  startPerformanceTiming,
} from '../../performance/performanceTiming'
import useBoundStore from '../../store/store'
import {
  type BoardHex,
  type BoardHexes,
  type BoardPiece,
  type CubeCoordinate,
  type HexMap,
  SELECT_PEN_MODE,
  Pieces,
} from '../../types'
import { CLICK_DRAG_TOLERANCE_PX } from '../../utils/constants'
import { triggerHaptic } from '../../utils/haptics'
import { genBoardHexID, getBoardHex3DCoords } from '../../utils/map-utils'
import { adoptTouch } from '../camera/adoptTouch'
import { TOUCH_DRAG_PIECE_OFFSET_PX } from './touchDragPan'

/**
 * Drag-to-move wiring: turns pointer events into the pure state machine in
 * data/dragMove.ts, locks the camera while a piece is pressed, updates the
 * drag preview in the store, and commits the drop with movePieces (one undo
 * step). One module, because a drag outlives the mesh it started on.
 *
 * Pieces call `pressPieceForDrag` from onPointerDown and
 * `reportDragTargetHex` from onPointerMove; hover handlers ask
 * `isDragPassThrough` so the pointer sees through the dragged piece.
 */

let state: DragState = initialDragState
let dragged: {
  bp: BoardPiece
  members: BoardPiece[]
  target: DragTarget | null
  targetWorldPoint?: { x: number; z: number }
} | null = null
/** Why the last press ended without a drop; null after a fresh press. */
let lastCancelReason: DragCancelReason | null = null
let targetKey = ''
let rotationSteps = 0
let addonAim: LaurAddonAim | null = null
let addonFreeRotation = 0
let battlementAim: EdgeAim | null = null
let wheelAccumulator = initialWheelRotationAccumulator
let wheelListenerActive = false
let hasShownWheelHint = false
let rotationHotkeyLabels: { previous?: string; next?: string } = {}
let cameraControlsRef: React.RefObject<CameraControls> | null = null
let getR3F: (() => RootState) | null = null
/** Set by reportDragTargetHex; cleared at the start of each pointermove. */
let hitThisMove = false
let hasLeftDock = false
let atMapBoundary = false
let edgeBumpKey = 0
let cachedBoundaryMap: HexMap | null = null
let cachedBoundaryHexes: ReadonlySet<string> | null = null
/** Where the drag ghost hangs on screen, in client pixels. */
let dragPointerScreen: { x: number; y: number } | null = null
let activePointerId: number | null = null
let cancelledForSecondPointer = false
let activePointerType = ''
let touchContextMenuHandler:
  | ((uid: string, position: { x: number; y: number }) => void)
  | null = null
let pendingLongPress: {
  pointerId: number
  uid: string
  x: number
  y: number
  startedAt: number
  timeout: number
} | null = null
let longPressPointerId: number | null = null
let longPressMenu: {
  uid: string
  x: number
  y: number
  openOnRelease: boolean
  previousHoveredPieceID: string
} | null = null
let clickSuppressionTimeout: ReturnType<typeof setTimeout> | null = null
const touchRaycaster = new Raycaster()
const touchPointerNdc = new Vector2()
const touchPlane = new Plane()
const touchPlanePoint = new Vector3()
const touchOffsetPoint = new Vector3()
const touchPlaneNormal = new Vector3(0, 1, 0)
const LONG_PRESS_DURATION_MS = 500

function stopLongPressTracking() {
  window.removeEventListener('pointermove', onLongPressPointerMove, true)
  window.removeEventListener('pointerup', onLongPressPointerUp, true)
  window.removeEventListener('pointercancel', onLongPressPointerCancel, true)
  window.removeEventListener('pointerdown', onLongPressPointerDown, true)
  window.removeEventListener('blur', onLongPressBlur)
}

function clearPendingLongPress() {
  if (!pendingLongPress) return
  window.clearTimeout(pendingLongPress.timeout)
  pendingLongPress = null
}

function clearLongPressHighlight() {
  if (!longPressMenu) return
  const { hoveredPieceID, toggleHoveredPieceID } = useBoundStore.getState()
  if (hoveredPieceID === longPressMenu.uid) {
    toggleHoveredPieceID(longPressMenu.previousHoveredPieceID)
  }
}

function cancelLongPressMenu() {
  if (!longPressMenu?.openOnRelease) return
  longPressMenu.openOnRelease = false
  clearLongPressHighlight()
}

function cancelLongPressForPointer(pointerId: number) {
  if (pendingLongPress?.pointerId === pointerId) {
    clearPendingLongPress()
    stopLongPressTracking()
  }
  if (longPressPointerId === pointerId) cancelLongPressMenu()
}

function onLongPressPointerMove(event: PointerEvent) {
  const pending = pendingLongPress
  if (
    pending?.pointerId === event.pointerId &&
    Math.hypot(event.clientX - pending.x, event.clientY - pending.y) >
      CLICK_DRAG_TOLERANCE_PX
  ) {
    if (
      performance.now() - pending.startedAt >= LONG_PRESS_DURATION_MS &&
      stroke?.start.pointerId === event.pointerId
    ) {
      finishStroke()
    }
    clearPendingLongPress()
    stopLongPressTracking()
    return
  }
  if (longPressPointerId !== event.pointerId || !longPressMenu) return
  if (
    Math.hypot(
      event.clientX - longPressMenu.x,
      event.clientY - longPressMenu.y,
    ) > CLICK_DRAG_TOLERANCE_PX
  ) {
    cancelLongPressMenu()
  }
}

function onLongPressPointerUp(event: PointerEvent) {
  if (longPressPointerId === event.pointerId) {
    const menu = longPressMenu
    event.preventDefault()
    event.stopImmediatePropagation()
    longPressPointerId = null
    clearLongPressHighlight()
    longPressMenu = null
    stopLongPressTracking()
    if (activePointerId === event.pointerId) {
      dispatch({ type: 'release' })
      end()
    }
    swallowNextClick()
    if (menu?.openOnRelease) {
      window.setTimeout(
        () => touchContextMenuHandler?.(menu.uid, { x: menu.x, y: menu.y }),
        0,
      )
    }
  }
  if (pendingLongPress?.pointerId === event.pointerId) {
    clearPendingLongPress()
    stopLongPressTracking()
  }
}

function onLongPressPointerCancel(event: PointerEvent) {
  if (longPressPointerId === event.pointerId) {
    longPressPointerId = null
    clearLongPressHighlight()
    longPressMenu = null
    stopLongPressTracking()
    return
  }
  if (pendingLongPress?.pointerId !== event.pointerId) return
  clearPendingLongPress()
  longPressPointerId = null
  stopLongPressTracking()
}

function onLongPressPointerDown(event: PointerEvent) {
  if (pendingLongPress && event.pointerId !== pendingLongPress.pointerId) {
    clearPendingLongPress()
    stopLongPressTracking()
  }
  if (longPressPointerId !== null && event.pointerId !== longPressPointerId) {
    cancelLongPressMenu()
  }
}

function onLongPressBlur() {
  clearPendingLongPress()
  longPressPointerId = null
  clearLongPressHighlight()
  longPressMenu = null
  stopLongPressTracking()
}

function startLongPress(event: PointerEvent, uid: string | undefined) {
  if (event.pointerType !== 'touch' || !event.isPrimary || !uid) return
  clearPendingLongPress()
  longPressPointerId = null
  const { pointerId, clientX: x, clientY: y } = event
  const startedAt = performance.now()
  const timeout = window.setTimeout(() => {
    const pending = pendingLongPress
    if (!pending || pending.pointerId !== pointerId) return
    pendingLongPress = null
    longPressPointerId = pointerId
    const { hoveredPieceID, toggleHoveredPieceID } = useBoundStore.getState()
    longPressMenu = {
      uid,
      x,
      y,
      openOnRelease: true,
      previousHoveredPieceID: hoveredPieceID,
    }
    toggleHoveredPieceID(uid)
    triggerHaptic('longPress', useBoundStore.getState().isVibrationEnabled)
    if (stroke?.start.pointerId === pointerId) finishStroke()
    if (activePointerId === pointerId && state.phase !== 'idle') {
      cancel('longpress')
    }
  }, LONG_PRESS_DURATION_MS)
  pendingLongPress = { pointerId, uid, x, y, startedAt, timeout }
  window.addEventListener('pointermove', onLongPressPointerMove, true)
  window.addEventListener('pointerup', onLongPressPointerUp, true)
  window.addEventListener('pointercancel', onLongPressPointerCancel, true)
  window.addEventListener('pointerdown', onLongPressPointerDown, true)
  window.addEventListener('blur', onLongPressBlur)
}

/** World.tsx registers the camera controls and the R3F state. */

let stroke:
  | {
      first?: { hex: BoardHex; point: { x: number; z: number } }
      lastPoint?: { x: number; z: number }
      start: PointerEvent
      seen: Set<string>
      id: string
      moving: boolean
      placed: boolean
      placedBattlementUIDs: Set<string>
      limitedMessageShown: boolean
      surfaceBoardHexes?: BoardHexes
      surfaceHexes?: Map<string, BoardHex>
      surfacePolicy?: string
    }
  | undefined
/** A press, drag or paint stroke has the camera off, and gives it back. */
export const isHoldingCamera = () =>
  state.phase !== 'idle' || stroke !== undefined

function beginStroke(event: PointerEvent) {
  if (
    !isCanvasEvent(event) ||
    event.button !== 0 ||
    !event.isPrimary ||
    stroke ||
    event.shiftKey ||
    event.ctrlKey ||
    event.metaKey
  )
    return
  const store = useBoundStore.getState()
  const id = getPieceIDForPenMode(store.penMode, store.pieceSize)
  if (piecesSoFar[id]?.size !== 1) return
  stroke = {
    start: event,
    id,
    seen: new Set(),
    moving: false,
    placed: false,
    placedBattlementUIDs: new Set(),
    limitedMessageShown: false,
  }
  lockCamera()
  window.addEventListener('pointermove', moveStroke, true)
  window.addEventListener('pointerup', finishStroke, true)
  window.addEventListener('pointercancel', finishStroke, true)
  window.addEventListener('blur', finishStroke)
}
function moveStroke(event: PointerEvent) {
  if (!stroke || stroke.start.pointerId !== event.pointerId) return
  const { start } = stroke
  const pending = pendingLongPress
  if (
    pending?.pointerId === event.pointerId &&
    performance.now() - pending.startedAt >= LONG_PRESS_DURATION_MS &&
    Math.hypot(event.clientX - pending.x, event.clientY - pending.y) >
      CLICK_DRAG_TOLERANCE_PX
  ) {
    clearPendingLongPress()
    stopLongPressTracking()
    finishStroke()
    return
  }
  if (
    Math.hypot(event.clientX - start.clientX, event.clientY - start.clientY) >
    CLICK_DRAG_TOLERANCE_PX
  ) {
    stroke.moving = true
    if (stroke.first) {
      const { hex, point } = stroke.first
      stroke.first = undefined
      paintStroke(hex, point)
    }
  }
}
function finishStroke(event?: Event) {
  if (
    !stroke ||
    (event instanceof PointerEvent &&
      event.pointerId !== stroke.start.pointerId)
  )
    return
  if (stroke.moving && event?.type === 'pointerup') {
    event.stopPropagation()
    swallowNextClick()
  }
  stroke = undefined
  restoreCamera()
  window.removeEventListener('pointermove', moveStroke, true)
  window.removeEventListener('pointerup', finishStroke, true)
  window.removeEventListener('pointercancel', finishStroke, true)
  window.removeEventListener('blur', finishStroke)
}
function paintStroke(hex: BoardHex, worldPoint?: { x: number; z: number }) {
  if (!stroke?.moving) return false
  const store = useBoundStore.getState()
  if (getPieceIDForPenMode(store.penMode, store.pieceSize) !== stroke.id)
    return false
  if (stroke.id === Pieces.battlement) {
    const activeStroke = stroke
    if (activeStroke.limitedMessageShown || !worldPoint) return true
    const policy = getPlacementPolicy(store.cameraMode, store.viewingLevel)
    const policyKey =
      policy.mode === 'exact'
        ? `${policy.mode}:${policy.displayedLevel}`
        : policy.mode
    for (const point of getBattlementStrokePath(
      activeStroke.lastPoint,
      worldPoint,
    )) {
      const current = useBoundStore.getState()
      if (
        activeStroke.surfaceBoardHexes !== current.boardHexes ||
        activeStroke.surfacePolicy !== policyKey
      ) {
        activeStroke.surfaceBoardHexes = current.boardHexes
        activeStroke.surfacePolicy = policyKey
        activeStroke.surfaceHexes = new Map()
        if (policy.mode === 'smart') {
          for (const surface of Object.values(current.boardHexes)) {
            if (surface.isVerticalClearanceHex) continue
            const key = `${surface.q},${surface.r},${surface.s}`
            const prior = activeStroke.surfaceHexes.get(key)
            if (!prior || surface.altitude > prior.altitude) {
              activeStroke.surfaceHexes.set(key, surface)
            }
          }
        }
      }
      const coords = worldToCube(point.x, point.z)
      const targetHex =
        policy.mode === 'exact'
          ? current.boardHexes[
              genBoardHexID({
                ...coords,
                altitude: policy.displayedLevel,
              })
            ]
          : activeStroke.surfaceHexes?.get(
              `${coords.q},${coords.r},${coords.s}`,
            )
      if (!targetHex) continue
      const result = paintBattlementStrokeEdge(
        targetHex,
        point,
        () => {
          const board = useBoundStore.getState()
          return {
            boardHexes: board.boardHexes,
            boardPieces: board.boardPieces,
            hexMap: board.hexMap,
            setsUsed: board.hexMap.setsUsed,
          }
        },
        policy,
        (rotation) => {
          if (activeStroke.limitedMessageShown) return 'stop'
          const before = useBoundStore.getState()
          const history = useBoundStore.temporal.getState()
          const batch = activeStroke.placed && history.isTracking
          if (batch) history.pause()
          try {
            placeFromGesture(
              activeStroke.id,
              rotation,
              targetHex,
              point,
              undefined,
              false,
              true,
            )
          } finally {
            if (batch) history.resume()
          }
          const after = useBoundStore.getState()
          if (before.boardPieces !== after.boardPieces) {
            activeStroke.placed = true
            for (const piece of after.boardPieces) {
              if (
                piece.inventoryID === Pieces.battlement &&
                !before.boardPieces.some(({ uid }) => uid === piece.uid)
              ) {
                activeStroke.placedBattlementUIDs.add(piece.uid)
              }
            }
            if (getPiecesLeft(after, Pieces.battlement) === 0) {
              activeStroke.limitedMessageShown = true
              warnNoPiecesLeft(piecesSoFar[Pieces.battlement], after)
              return 'stop'
            }
            return 'placed'
          }
          if (getPiecesLeft(after, Pieces.battlement) === 0) {
            activeStroke.limitedMessageShown = true
            return 'stop'
          }
          return 'skip'
        },
      )
      if (result === 'stop') break
    }
    activeStroke.lastPoint = worldPoint
    return true
  }
  const key = visitHex(stroke.seen, hex.q, hex.r)
  if (!key) return true
  stroke.seen.add(key)
  const history = useBoundStore.temporal.getState()
  const batch = stroke.placed && history.isTracking
  if (batch) history.pause()
  try {
    placeFromGesture(
      stroke.id,
      getPaintRotation(stroke.id, hex, store.penModeRotation),
      hex,
      worldPoint,
    )
    if (store.boardPieces !== useBoundStore.getState().boardPieces)
      stroke.placed = true
  } finally {
    if (batch) history.resume()
  }
  return true
}
export function registerDragContext(
  controlsRef: React.RefObject<CameraControls>,
  get: () => RootState,
) {
  cameraControlsRef = controlsRef
  getR3F = get
  window.addEventListener('pointerdown', beginStroke, true)
  return () => {
    window.removeEventListener('pointerdown', beginStroke, true)
    finishStroke()
    end()
    cameraControlsRef = null
    getR3F = null
  }
}

export function registerTouchContextMenuHandler(
  handler: (uid: string, position: { x: number; y: number }) => void,
) {
  touchContextMenuHandler = handler
  return () => {
    if (touchContextMenuHandler === handler) touchContextMenuHandler = null
  }
}

/** For window.__TEST__ (read-only). */
export const getDragState = () => state
export const getLastDragCancelReason = () => lastCancelReason
/**
 * The point under the pointer at a given world height, through the camera as
 * it is now. The ghost is placed from this alone, so neither a turn nor a
 * change of target hex can move it.
 */
export const getDragPointerPointAtHeight = (height: number) =>
  dragPointerScreen ? raycastToHeight(dragPointerScreen, height) : null
export const getDragSourcePreview = () => {
  if (!dragged || state.phase !== 'dragging') return null
  const rotated = rotateDragMembers(
    dragged.members,
    dragged.bp.uid,
    state.grabOffset,
    rotationSteps,
  )
  return {
    members: rotated.members,
    grabbedHex: {
      q: rotated.bp.pieceCoords.q + rotated.grabOffset.q,
      r: rotated.bp.pieceCoords.r + rotated.grabOffset.r,
      s: rotated.bp.pieceCoords.s + rotated.grabOffset.s,
      altitude: rotated.bp.altitude,
    },
  }
}

export function setDragRotationHotkeyLabels(labels: {
  previous?: string
  next?: string
}) {
  rotationHotkeyLabels = labels
}

/** A pending press counts too, so rotation cannot mutate its stale drag data. */
export const hasDragRotationPress = () => state.phase !== 'idle'

export function cancelDragForModeChange() {
  clearPendingLongPress()
  longPressPointerId = null
  clearLongPressHighlight()
  longPressMenu = null
  stopLongPressTracking()
  cancel('modechange')
}

export function rotateDragWithHotkey(direction: 1 | -1) {
  if (!hasDragRotationPress()) return false
  if (state.phase !== 'dragging' || !dragged) return true

  const piece = piecesSoFar[dragged.bp.inventoryID]
  if (!piece || !shouldRotateDragWithWheel(piece, dragged.members.length)) {
    return true
  }

  const time = performance.now()
  if (
    wheelAccumulator.lastStepAt !== null &&
    time - wheelAccumulator.lastStepAt < WHEEL_ROTATION_COOLDOWN_MS
  ) {
    return true
  }

  wheelAccumulator = {
    accumulatedPixels: 0,
    lastEventAt: time,
    lastStepAt: time,
  }
  applyRotationStep(direction)
  return true
}

// --- Camera lock ---

/**
 * The camera must ignore the press synchronously: R3F's pointerdown
 * listener runs before camera-controls' (both are on the same element), so
 * a React re-render is too late. The store flag keeps a re-render from
 * turning it back on. Ending a drag restores the user's own lock.
 */
function lockCamera() {
  if (cameraControlsRef?.current) cameraControlsRef.current.enabled = false
}
export function restoreCamera() {
  const { isCameraDisabled, isTakingPicture, isDraggingPiece } =
    useBoundStore.getState()
  if (cameraControlsRef?.current) {
    cameraControlsRef.current.enabled = !(
      (isCameraDisabled && !isTakingPicture) ||
      isDraggingPiece
    )
  }
}

/**
 * R3F remembers which objects stopped a hover (internal.hovered entries'
 * `stopped`) and keeps stopping propagation for them on every move, so the
 * piece under the cursor when the drag starts would go on hiding what is
 * beneath it until the pointer left and came back. `internal.hovered` is not
 * public R3F API: after an R3F upgrade, check that a dragged piece still finds
 * the hex under it.
 */
function forgetStoppedHovers() {
  const hovered = getR3F?.().internal.hovered
  if (!hovered) return
  for (const entry of hovered.values()) {
    ;(entry as { stopped?: boolean }).stopped = false
  }
}

// --- Window listeners while a press is in progress ---

const isCanvasEvent = (event: Event) => {
  const canvas = getR3F?.().gl.domElement
  return (
    !!canvas && event.target instanceof Node && canvas.contains(event.target)
  )
}

function dispatch(event: DragEvent) {
  const next = dragReducer(state, event)
  state = next.state
  return next.outcome
}

function onWindowPointerMoveCapture(event: PointerEvent) {
  if (event.pointerId !== activePointerId) return
  const startedAt = startPerformanceTiming()
  try {
    // before R3F handles this move: nothing has reported a target yet
    trail = trail.filter((p) => event.timeStamp - p.t <= 110)
    trail.push(sample(event))
    hitThisMove = false
    hasLeftDock ||= !isDockDrop(event, false)
    dragPointerScreen = getGhostScreenPoint(event)
    const origin =
      state.phase === 'pressed'
        ? state.start
        : { x: event.clientX, y: event.clientY }
    const outcome = dispatch({
      type: 'move',
      x: event.clientX,
      y: event.clientY,
    })
    if (outcome.type === 'start' && dragged) {
      forgetStoppedHovers()
      setPreview(null)
      rotationSteps = 0
      addonAim = null
      battlementAim = null
      wheelAccumulator = initialWheelRotationAccumulator
      listenWheel()
      showWheelHint()
      if (
        activePointerType === 'touch' &&
        cameraControlsRef?.current &&
        getR3F
      ) {
        startTouchDragPan({
          pointerId: event.pointerId,
          origin,
          current: { x: event.clientX, y: event.clientY },
          canvas: getR3F().gl.domElement,
          controls: cameraControlsRef.current,
          get: getR3F,
          getHexMap: () => useBoundStore.getState().hexMap,
          resisted: useBoundStore.getState().isCameraDisabled,
          onError: () => cancel('pointercancel'),
        })
      }
    }
    if (state.phase === 'dragging' && activePointerType === 'touch') {
      updateTouchDragPan(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      })
    }
  } finally {
    finishPerformanceTiming('drag.pointerMoveCapture', startedAt)
  }
}

function onWindowPointerMove(event: PointerEvent) {
  if (event.pointerId !== activePointerId) return
  const startedAt = startPerformanceTiming()
  try {
    if (state.phase === 'dragging' && !hitThisMove) {
      if (useBoundStore.getState().hexMap.shape === 'infinite') {
        setTarget(null, getPointerWorldPoint(event) ?? undefined)
      } else {
        const point = getPointerWorldPoint(event)
        const current = dragged?.target?.pointerHex
        const board = useBoundStore.getState()
        const fallback = dragged
          ? board.boardHexes[
              genBoardHexID({
                ...dragged.bp.pieceCoords,
                altitude: 0,
              })
            ]
          : undefined
        const base = current ?? fallback
        if (point && dragged && base) {
          const coords = worldToCube(point.x, point.z)
          setTarget(
            {
              ...base,
              ...coords,
              id: genBoardHexID({ ...coords, altitude: base.altitude }),
              pieceID: '',
              inventoryID: '',
              boardPieceUID: undefined,
            },
            point,
          )
        }
      }
    }
    // The ghost follows even when the move changes no target
    if (state.phase === 'dragging') getR3F?.().invalidate()
  } finally {
    finishPerformanceTiming('drag.pointerMove', startedAt)
  }
}

/**
 * Whether letting go here puts the piece back. A zone marked "start" only counts
 * for a pull that has not left the dock yet: in landscape the finger may be over
 * the strip while the piece, drawn above it, is on the map.
 */
export function isDockDrop(event: PointerEvent, hasLeftDock = true) {
  const zones =
    globalThis.document?.querySelectorAll('[data-return-zone]') ?? []
  return [...zones].some((zone) => {
    if (hasLeftDock && zone.getAttribute('data-return-zone') === 'start')
      return false
    const rect = zone.getBoundingClientRect()
    return (
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom &&
      event.clientX >= rect.left &&
      event.clientX <= rect.right
    )
  })
}
function onWindowPointerUpCapture(event: PointerEvent) {
  if (event.pointerId !== activePointerId) return
  if (event.button !== 0) return
  let swallow = shouldSwallowRelease(state)
  if (dragged && state.phase === 'pressed') {
    const tap = { ...sample(event), id: dragged.bp.uid }
    if (doubleTap(taps, tap)) {
      returnPieces(dragged.bp, event)
      swallow = true
      taps = undefined
    } else taps = tap
  }
  const outcome = dispatch({ type: 'release' })
  if (outcome.type === 'drop' && dragged) {
    taps = undefined
    // Touch edge pan temporarily disables pointer events outside the canvas.
    const overDock = isDockDrop(event, hasLeftDock)
    if (
      overDock ||
      (dragged.bp.uid !== NEW_UID && flickDown(trail[0], sample(event)))
    ) {
      if (dragged.bp.uid !== NEW_UID) returnPieces(dragged.bp, event)
    } else
      drop(
        isCanvasEvent(event) ||
          useBoundStore.getState().hexMap.shape !== 'infinite'
          ? dragged.target
          : null,
      )
  }
  if (swallow) {
    // runs before R3F's listeners: no model, cap, pen paint or "clicked
    // nothing" deselect sees this release, nor the click that follows it
    event.stopPropagation()
    swallowNextClick()
  }
  end()
}

function onWindowPointerCancel(event: PointerEvent) {
  if (event.pointerId !== activePointerId) return
  cancel('pointercancel')
  activePointerId = null
}

function onCanvasPointerLeave(event: PointerEvent) {
  if (event.pointerId !== activePointerId) return
  if (
    state.phase === 'dragging' &&
    (activePointerType === 'touch' ||
      useBoundStore.getState().hexMap.shape !== 'infinite')
  ) {
    return
  }
  cancelLongPressForPointer(event.pointerId)
  cancel('canvasleave')
}

function onCanvasLostPointerCapture(event: PointerEvent) {
  if (event.pointerId !== activePointerId) return
  cancelLongPressForPointer(event.pointerId)
  cancel('lostcapture')
}

function onWindowWheelCapture(event: WheelEvent) {
  if (!isCanvasEvent(event)) return
  const wheelRotationEnabled =
    useBoundStore.getState().isScrollWheelRotatesPieces
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault()
    if (wheelRotationEnabled) {
      wheelAccumulator = initialWheelRotationAccumulator
      return
    }
  }
  if (state.phase !== 'dragging' || !dragged) return
  event.preventDefault()
  event.stopPropagation()

  const piece = piecesSoFar[dragged.bp.inventoryID]
  if (!piece) return
  if (!shouldRotateDragWithWheel(piece, dragged.members.length)) {
    wheelAccumulator = initialWheelRotationAccumulator
    return
  }

  const result = accumulateWheelRotation(wheelAccumulator, {
    deltaY: event.deltaY,
    deltaMode: event.deltaMode,
    time: performance.now(),
    pagePixels: window.innerHeight,
  })
  wheelAccumulator = result.state
  if (result.step === 0) return

  applyRotationStep(result.step)
}

function applyRotationStep(step: -1 | 1) {
  const piece = dragged && piecesSoFar[dragged.bp.inventoryID]
  if (
    dragged &&
    piece &&
    isPortAddonPieceID(piece.id) &&
    dragged.members.length === 1
  ) {
    if (addonAim) {
      addonAim = turnLaurAddonAim(addonAim, step)
    } else {
      const store = useBoundStore.getState()
      const rotations = getLaurAddonRotationChoices(
        piece.id,
        dragged.target?.pointerHex,
        store.boardPieces,
        addonFreeRotation,
        dragged.bp.uid,
      )
      if (rotations.length === 1) return
      const current = rotations.indexOf(addonFreeRotation)
      const next =
        current < 0
          ? step === 1
            ? 0
            : rotations.length - 1
          : (current + step + rotations.length) % rotations.length
      addonFreeRotation = rotations[next]
    }
    if (dragged.target) {
      setTarget(dragged.target.pointerHex, dragged.targetWorldPoint)
    }
    return
  }
  rotationSteps = normalizeRotationSteps(rotationSteps + step)
  if (dragged?.target) {
    setTarget(dragged.target.pointerHex, dragged.targetWorldPoint)
  } else {
    const { cameraMode, birdsEyeLook } = useBoundStore.getState()
    if (cameraMode === 'birdsEye' && birdsEyeLook === 'flatTiles') {
      setPreview(null)
    }
  }
}

function onWindowKeyDownCapture(event: KeyboardEvent) {
  const startedAt = startPerformanceTiming()
  try {
    if (
      state.phase === 'dragging' &&
      event.key.toLowerCase() === 'r' &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      event.preventDefault()
      event.stopImmediatePropagation()
      if (!event.repeat) applyRotationStep(event.shiftKey ? -1 : 1)
      return
    }
    if (event.key !== 'Escape' || state.phase === 'idle') return
    // no other Escape handling (hotkeys, dialogs) during a press
    event.preventDefault()
    event.stopPropagation()
    cancel('escape')
  } finally {
    finishPerformanceTiming('drag.keydown', startedAt)
  }
}

function onWindowBlur() {
  onLongPressBlur()
  cancel('blur')
}

function onWindowPointerDownCapture(event: PointerEvent) {
  if (
    activePointerId !== null &&
    event.pointerId !== activePointerId &&
    event.pointerType === 'touch'
  ) {
    if (state.phase === 'dragging') {
      event.preventDefault()
      event.stopImmediatePropagation()
      applyRotationStep(1)
      return
    }
    cancelledForSecondPointer = true
    const firstFinger = trail[trail.length - 1]
    const firstPointerId = activePointerId
    const wasPressed = state.phase === 'pressed'
    cancel('secondpointer')
    if (wasPressed && firstFinger && cameraControlsRef?.current)
      adoptTouch(cameraControlsRef.current, {
        pointerId: firstPointerId,
        x: firstFinger.x,
        y: firstFinger.y,
      })
  }
  // the release of a cancelled drag never came (e.g. it happened in another
  // window): a new press must not have its release swallowed
  if (
    state.phase === 'idle' &&
    state.swallowRelease &&
    !cancelledForSecondPointer
  ) {
    state = initialDragState
    unlisten()
  }
  cancelledForSecondPointer = false
}

function onWindowContextMenuCapture(event: MouseEvent) {
  if (state.phase === 'idle') return
  event.preventDefault()
  event.stopPropagation()
  cancel('rightclick')
}

function onWindowClickCapture(event: MouseEvent) {
  event.stopPropagation()
  stopSwallowingClicks()
}

function swallowNextClick() {
  stopSwallowingClicks()
  window.addEventListener('click', onWindowClickCapture, true)
  // a release outside the page sends no click: the next press clears it
  window.addEventListener('pointerdown', stopSwallowingClicks, true)
  clickSuppressionTimeout = setTimeout(stopSwallowingClicks, 400)
}

function stopSwallowingClicks() {
  window.removeEventListener('click', onWindowClickCapture, true)
  window.removeEventListener('pointerdown', stopSwallowingClicks, true)
  if (clickSuppressionTimeout !== null) {
    clearTimeout(clickSuppressionTimeout)
    clickSuppressionTimeout = null
  }
}

function listen() {
  window.addEventListener('pointermove', onWindowPointerMoveCapture, true)
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUpCapture, true)
  window.addEventListener('pointercancel', onWindowPointerCancel)
  window.addEventListener('keydown', onWindowKeyDownCapture, true)
  window.addEventListener('blur', onWindowBlur)
  window.addEventListener('pointerdown', onWindowPointerDownCapture, true)
  window.addEventListener('contextmenu', onWindowContextMenuCapture, true)
  const canvas = getR3F?.().gl.domElement
  canvas?.addEventListener('pointerleave', onCanvasPointerLeave)
  canvas?.addEventListener('lostpointercapture', onCanvasLostPointerCapture)
}

function listenWheel() {
  if (wheelListenerActive) return
  window.addEventListener('wheel', onWindowWheelCapture, {
    capture: true,
    passive: false,
  })
  wheelListenerActive = true
}

function unlistenWheel() {
  if (!wheelListenerActive) return
  window.removeEventListener('wheel', onWindowWheelCapture, true)
  wheelListenerActive = false
}

function unlisten() {
  unlistenWheel()
  window.removeEventListener('pointermove', onWindowPointerMoveCapture, true)
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUpCapture, true)
  window.removeEventListener('pointercancel', onWindowPointerCancel)
  window.removeEventListener('keydown', onWindowKeyDownCapture, true)
  window.removeEventListener('blur', onWindowBlur)
  window.removeEventListener('pointerdown', onWindowPointerDownCapture, true)
  window.removeEventListener('contextmenu', onWindowContextMenuCapture, true)
  const canvas = getR3F?.().gl.domElement
  canvas?.removeEventListener('pointerleave', onCanvasPointerLeave)
  canvas?.removeEventListener('lostpointercapture', onCanvasLostPointerCapture)
}

// --- Press, target, drop ---

/** Two fingers move the camera; the second one never picks a piece up. */
export function isSecondFinger(event: PointerEvent) {
  return event.pointerType === 'touch' && event.isPrimary === false
}

/**
 * onPointerDown on any rendering of a placed piece. Starts a press only
 * for the hit piece or its selection group. Stops propagation so only
 * the front-most piece decides.
 */
export function pressPieceForDrag(
  event: ThreeEvent<PointerEvent>,
  uid: string | undefined,
  hex?: BoardHex,
) {
  if (useBoundStore.getState().isTakingPicture) return
  if (uid) {
    event.stopPropagation()
    startLongPress(event.nativeEvent, uid)
  }
  if (stroke && uid && useBoundStore.getState().selectedPieceIDs.includes(uid))
    finishStroke()
  if (stroke) {
    const first = hex ?? (uid ? findPieceHexAt(uid, event.point) : undefined)
    if (first) {
      stroke.first = { hex: first, point: event.point.clone() }
      event.stopPropagation()
    }
    return
  }
  if (!uid) {
    taps = undefined
    return
  }
  if (event.button !== 0 || state.phase !== 'idle') return
  if (isSecondFinger(event.nativeEvent)) return
  const {
    selectedPieceIDs,
    boardPieces,
    boardHexes,
    hexMap,
    cameraMode,
    isShowStartZones,
    isShowGlyphs,
  } = useBoundStore.getState()
  if (
    (useBoundStore.getState().penMode !== SELECT_PEN_MODE &&
      !selectedPieceIDs.includes(uid)) ||
    event.shiftKey ||
    event.ctrlKey ||
    event.metaKey
  )
    return
  if (!useBoundStore.getState().isMovePiecesEnabled) return
  const selectedMembers = getDraggableSelectionGroup(
    selectedPieceIDs.includes(uid) ? selectedPieceIDs : [uid],
    uid,
    boardPieces,
    isShowStartZones,
    isShowGlyphs,
  )
  if (!selectedMembers) return
  const members =
    cameraMode === 'birdsEye'
      ? includeExactSeatedDragMembers(
          { boardHexes, boardPieces, hexMap, setsUsed: hexMap.setsUsed },
          selectedMembers,
        )
      : selectedMembers
  const bp = members.find((piece) => piece.uid === uid)
  const piece = bp && piecesSoFar[bp.inventoryID]
  if (!bp || !isDraggablePiece(piece)) return

  beginPress(
    event.nativeEvent,
    bp,
    members,
    getGrabOffset(piece, bp, event.point),
  )
}
export const NEW_UID = 'dock:preview'
let taps: Tap | undefined
let trail: Sample[] = []
function beginPress(
  event: PointerEvent,
  bp: BoardPiece,
  members: BoardPiece[],
  offset: BoardPiece['pieceCoords'],
) {
  trail = [sample(event)]
  lockCamera()
  stopSwallowingClicks()
  activePointerId = event.pointerId
  activePointerType = event.pointerType
  dragged = { bp, members, target: null }
  hasLeftDock = false
  atMapBoundary = false
  edgeBumpKey = 0
  lastCancelReason = null
  dragPointerScreen = getGhostScreenPoint(event)
  targetKey = ''
  rotationSteps = 0
  addonAim = null
  addonFreeRotation = bp.rotation
  battlementAim = null
  wheelAccumulator = initialWheelRotationAccumulator
  dispatch({
    type: 'press',
    uid: bp.uid,
    x: event.clientX,
    y: event.clientY,
    grabOffset: offset,
  })
  useBoundStore.getState().setDragState(true, null)
  listen()
}

export function pullPiece(
  start: PointerEvent,
  event: PointerEvent,
  inventoryID: string,
) {
  const canvas = getR3F?.().gl.domElement
  if (!canvas || state.phase !== 'idle' || !piecesSoFar[inventoryID]) return
  const zero = { q: 0, r: 0, s: 0 }
  const bp = {
    uid: NEW_UID,
    inventoryID,
    rotation: useBoundStore.getState().penModeRotation,
    altitude: 0,
    pieceCoords: zero,
  }
  canvas.setPointerCapture(event.pointerId)
  beginPress(start, bp, [bp], zero)
  onWindowPointerMoveCapture(event)
}
/** Where a hex is on the page, and whether the map's view shows it. */
export function getScreenPoint(hex: CubeCoordinate & { altitude: number }) {
  const view = getR3F?.()
  if (!view) return null
  const rect = view.gl.domElement.getBoundingClientRect()
  const center = getBoardHex3DCoords(hex)
  const { x, y, z } = new Vector3(center.x, center.y, center.z).project(
    view.camera,
  )
  return {
    x: rect.x + ((x + 1) * rect.width) / 2,
    y: rect.y + ((1 - y) * rect.height) / 2,
    visible: Math.abs(x) <= 1 && Math.abs(y) <= 1 && Math.abs(z) <= 1,
  }
}
function returnPieces(bp: BoardPiece, event: PointerEvent) {
  const store = useBoundStore.getState()
  const ids = store.selectedPieceIDs.includes(bp.uid)
    ? store.selectedPieceIDs
    : [bp.uid]
  store.pushPendingUndoSelectionRestore([...ids])
  const history = useBoundStore.temporal.getState()
  try {
    for (const [i, id] of ids.entries()) {
      const item = store.boardPieces.find((p) => p.uid === id)
      if (!item) continue
      const origin =
        (ids.length > 1 &&
          getScreenPoint({ ...item.pieceCoords, altitude: item.altitude })) ||
        sample(event)
      window.dispatchEvent(
        new CustomEvent('dock-return', {
          detail: { ...origin, id: item.inventoryID, index: i },
        }),
      )
      if (i === 1) history.pause()
      store.unpaintTile(id)
    }
  } finally {
    if (ids.length > 1) history.resume()
  }
  store.setSelectedPieceIDs([])
}
/** A drag is in progress (cheap; check it before costly lookups). */
export const isDragging = () => state.phase === 'dragging'
export const isVoidMatDragging = () =>
  state.phase === 'dragging' &&
  !!dragged &&
  isVoidMatPieceID(dragged.bp.inventoryID)

/** Whether a hover on this piece should be ignored (not stopped). */
export const isDragPassThrough = (uid: string | undefined) =>
  state.phase === 'dragging' &&
  !!uid &&
  !!dragged?.members.some((member) => member.uid === uid)

/** Whether this ship can be a target for the solid land being dragged. */
export function canDragLandOverShipDeck(shipUID: string | undefined) {
  return (
    state.phase === 'dragging' &&
    !!dragged &&
    isSolidTerrainHex(piecesSoFar[dragged.bp.inventoryID]?.terrain ?? '') &&
    !dragged.members.some((member) => member.uid === shipUID)
  )
}

/**
 * onPointerMove on a hex surface (cap, table hex, castle top, a piece's
 * support). Returns true when it took the move as the drag target, so the
 * caller stops propagation; false while not dragging, and for anything the
 * dragged piece owns (`ownerUID`, the hex's piece by default), so the
 * pointer passes through to what is beneath. `worldPoint` preserves the
 * raycast x/z for Laur add-on side and vertex resolution.
 */
export function reportDragTargetHex(
  hex: BoardHex | undefined,
  ownerUID = hex?.boardPieceUID,
  worldPoint?: { x: number; z: number },
  screenPoint?: { x: number; y: number },
): boolean {
  if (
    stroke?.id === Pieces.battlement &&
    ownerUID &&
    stroke.placedBattlementUIDs.has(ownerUID)
  ) {
    if (worldPoint) stroke.lastPoint = worldPoint
    return true
  }
  if (hex && paintStroke(hex, worldPoint)) return true
  if (state.phase !== 'dragging' || !dragged || !hex) return false
  const battlement = getPointedBattlementAim(screenPoint)
  if (battlement)
    return reportResolvedDragTarget(battlement.hex, undefined, battlement.point)
  const shifted = getTouchOffsetTarget(hex, worldPoint, screenPoint)
  const shiftedOwnerUID =
    activePointerType === 'touch' ? shifted.hex.boardPieceUID : ownerUID
  return reportResolvedDragTarget(
    shifted.hex,
    shiftedOwnerUID,
    shifted.worldPoint,
  )
}

/**
 * A ship deck is a target only for solid land. Touch uses the existing shifted
 * ghost point to select which of the ship's two deck hexes is under the drag.
 */
export function reportShipDeckDragTarget(
  section: 'forward' | 'aft',
  hex: BoardHex,
  otherDeckHex: BoardHex,
  shipUID: string,
  worldPoint?: { x: number; z: number },
  screenPoint?: { x: number; y: number },
): 'forward' | 'aft' | null {
  if (stroke?.moving) {
    const store = useBoundStore.getState()
    const id = getPieceIDForPenMode(store.penMode, store.pieceSize)
    if (isSolidTerrainHex(piecesSoFar[id]?.terrain ?? '')) {
      return reportDragTargetHex(hex, shipUID, worldPoint, screenPoint)
        ? section
        : null
    }
  }
  if (!canDragLandOverShipDeck(shipUID)) return null
  const shifted = getTouchOffsetTarget(hex, worldPoint, screenPoint)
  let targetSection = section
  if (activePointerType === 'touch') {
    const shiftedSection = getShipDeckSectionAtPointer(
      section === 'forward' ? hex : otherDeckHex,
      section === 'aft' ? hex : otherDeckHex,
      shifted.hex,
    )
    if (!shiftedSection) return null
    targetSection = shiftedSection
    const targetHex = targetSection === section ? hex : otherDeckHex
    return reportResolvedDragTarget(
      targetHex,
      shifted.hex.boardPieceUID,
      shifted.worldPoint,
    )
      ? targetSection
      : null
  }
  return reportResolvedDragTarget(hex, shipUID, shifted.worldPoint)
    ? targetSection
    : null
}

function reportResolvedDragTarget(
  hex: BoardHex,
  shiftedOwnerUID: string | undefined,
  worldPoint?: { x: number; z: number },
): boolean {
  if (state.phase !== 'dragging' || !dragged) return false
  if (
    shiftedOwnerUID &&
    dragged.members.some((member) => member.uid === shiftedOwnerUID)
  ) {
    return false
  }
  const targetHex = getLadderDragTargetHex(hex, shiftedOwnerUID)
  hitThisMove = true
  setTarget(targetHex, worldPoint)
  return true
}

/** The battlement model a dragged banner points at, above the finger on touch. */
function getPointedBattlementAim(screenPoint?: { x: number; y: number }) {
  if (
    !screenPoint ||
    !getR3F ||
    dragged?.members.length !== 1 ||
    dragged.bp.inventoryID !== Pieces.fortressBanner
  )
    return
  const { camera, gl, scene } = getR3F()
  const bounds = gl.domElement.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return
  const y = screenPoint.y - (activePointerType === 'touch' ? 64 : 0)
  touchRaycaster.setFromCamera(
    touchPointerNdc.set(
      ((screenPoint.x - bounds.left) / bounds.width) * 2 - 1,
      -(((y - bounds.top) / bounds.height) * 2 - 1),
    ),
    camera,
  )
  const { boardHexes, boardPieces } = useBoundStore.getState()
  let nearest: { uid: string; distance: number } | undefined
  scene.traverseVisible((object) => {
    const { boardPieceUID, inventoryID } = object.userData
    if (!boardPieceUID || inventoryID !== Pieces.battlement) return
    const [hit] = touchRaycaster.intersectObject(object)
    if (hit && (!nearest || hit.distance < nearest.distance))
      nearest = { uid: boardPieceUID, distance: hit.distance }
  })
  const battlement = boardPieces.find(({ uid }) => uid === nearest?.uid)
  return battlement && getBattlementAim(battlement, boardHexes)
}

function getTouchOffsetTarget(
  hex: BoardHex,
  worldPoint: { x: number; z: number } | undefined,
  screenPoint: { x: number; y: number } | undefined,
) {
  if (
    !worldPoint ||
    !screenPoint ||
    !dragged ||
    !getR3F ||
    activePointerType !== 'touch'
  ) {
    return { hex, worldPoint }
  }

  const canvas = getR3F().gl.domElement
  const bounds = canvas.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return { hex, worldPoint }
  const { camera } = getR3F()
  const { boardHexes: currentBoardHexes } = useBoundStore.getState()
  const supportHex =
    currentBoardHexes[
      genBoardHexID({
        q: hex.q,
        r: hex.r,
        s: hex.s,
        altitude: hex.altitude,
      })
    ]
  const planeY = getBoardHex3DCoords({
    q: hex.q,
    r: hex.r,
    s: hex.s,
    altitude: supportHex?.altitude ?? hex.altitude,
  }).y
  touchPlane.set(touchPlaneNormal, -planeY)
  touchRaycaster.setFromCamera(
    touchPointerNdc.set(
      ((screenPoint.x - bounds.left) / bounds.width) * 2 - 1,
      -(((screenPoint.y - 64 - bounds.top) / bounds.height) * 2 - 1),
    ),
    camera,
  )
  const fingerPlanePoint = touchRaycaster.ray.intersectPlane(
    touchPlane,
    touchPlanePoint,
  )
  if (!fingerPlanePoint) return { hex, worldPoint }
  touchRaycaster.setFromCamera(
    touchPointerNdc.set(
      ((screenPoint.x - bounds.left) / bounds.width) * 2 - 1,
      -(((screenPoint.y - bounds.top) / bounds.height) * 2 - 1),
    ),
    camera,
  )
  const offsetPlanePoint = touchRaycaster.ray.intersectPlane(
    touchPlane,
    touchOffsetPoint,
  )
  if (!offsetPlanePoint) return { hex, worldPoint }
  const shiftedWorldPoint = {
    x: worldPoint.x + fingerPlanePoint.x - offsetPlanePoint.x,
    z: worldPoint.z + fingerPlanePoint.z - offsetPlanePoint.z,
  }
  const pointerCoords = worldToCube(shiftedWorldPoint.x, shiftedWorldPoint.z)
  const pointerHex =
    currentBoardHexes[
      genBoardHexID({
        ...pointerCoords,
        altitude: supportHex?.altitude ?? hex.altitude,
      })
    ] ??
    ({
      ...hex,
      ...pointerCoords,
      boardPieceUID: '',
      inventoryID: '',
      pieceID: '',
    } satisfies BoardHex)
  return { hex: pointerHex, worldPoint: shiftedWorldPoint }
}

/** A finger would hide the piece, so it hangs above a touch pointer. */
const getGhostScreenPoint = (event: PointerEvent) => ({
  x: event.clientX,
  y:
    event.clientY -
    (event.pointerType === 'touch' ? TOUCH_DRAG_PIECE_OFFSET_PX : 0),
})

export function getPointerWorldPoint(event: PointerEvent) {
  return raycastToHeight(getGhostScreenPoint(event), 0)
}

function raycastToHeight(screen: { x: number; y: number }, height: number) {
  const { gl, camera } = getR3F?.() ?? {}
  if (!gl || !camera) return null
  const bounds = gl.domElement.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return null
  touchPlane.set(touchPlaneNormal, -height)
  camera.updateMatrixWorld()
  touchRaycaster.setFromCamera(
    touchPointerNdc.set(
      ((screen.x - bounds.left) / bounds.width) * 2 - 1,
      -(((screen.y - bounds.top) / bounds.height) * 2 - 1),
    ),
    camera,
  )
  const point = touchRaycaster.ray.intersectPlane(touchPlane, touchPlanePoint)
  return point ? { x: point.x, z: point.z } : null
}

function getBoundaryHexes(hexMap: HexMap) {
  if (hexMap.shape === 'infinite') return null
  if (cachedBoundaryMap !== hexMap) {
    cachedBoundaryMap = hexMap
    cachedBoundaryHexes = mapTableHexes(hexMap)
  }
  return cachedBoundaryHexes
}

function getLadderDragTargetHex(
  hex: BoardHex,
  ownerUID: string | undefined,
): BoardHex {
  if (
    !ownerUID ||
    piecesSoFar[dragged?.bp.inventoryID ?? '']?.id !== Pieces.ladder
  ) {
    return hex
  }
  const { boardHexes, boardPieces } = useBoundStore.getState()
  const target = boardPieces.find((piece) => piece.uid === ownerUID)
  if (target?.inventoryID !== Pieces.ladder) return hex

  const originID = genBoardHexID({
    ...target.pieceCoords,
    altitude: target.altitude + 1,
  })
  const origin = boardHexes[originID]
  return origin?.boardPieceUID === target.uid ? origin : hex
}

/**
 * The hex a press point on a piece stands for: the piece's highest hex in
 * the column under the point (for a tile's side or a model).
 */
export function findPieceHexAt(
  uid: string,
  point: { x: number; z: number },
): BoardHex | undefined {
  const { boardHexes } = useBoundStore.getState()
  const coords = worldToCube(point.x, point.z)
  let best: BoardHex | undefined
  for (let altitude = 0; altitude <= 40; altitude += 0.5) {
    const hex = boardHexes[genBoardHexID({ ...coords, altitude })]
    if (hex?.boardPieceUID === uid && !hex.isVerticalClearanceHex) best = hex
  }
  return best
}

function setTarget(
  hex: BoardHex | null,
  worldPoint?: { x: number; z: number },
  heldAtBoundary = false,
  allowBoundaryClamp = true,
) {
  if (!dragged) return
  if (!hex) {
    atMapBoundary = false
    targetKey = ''
    addonAim = null
    dragged.target = null
    dragged.targetWorldPoint = undefined
    setPreview(null)
    return
  }
  const piece = piecesSoFar[dragged.bp.inventoryID]
  if (!piece) return
  dragged.targetWorldPoint = worldPoint
  if (piece.id === Pieces.ladder) {
    const currentRotation = normalizeRotationSteps(
      dragged.bp.rotation + rotationSteps,
    )
    const sectorRotation = getLadderSectorRotation(
      hex,
      worldPoint,
      currentRotation,
    )
    if (sectorRotation !== null) {
      rotationSteps = normalizeRotationSteps(
        rotationSteps + shortestRotationSteps(currentRotation, sectorRotation),
      )
    }
  }
  const store = useBoundStore.getState()
  let addonRotation: number | undefined
  if (isPortAddonPieceID(piece.id) && dragged.members.length === 1) {
    const candidates = getLaurAddonOpenRotations(
      piece.id,
      hex,
      hex.altitude,
      store.boardPieces,
      dragged.bp.uid,
    )
    addonAim = getLaurAddonAim(
      addonAim,
      piece.id,
      hex,
      worldPoint ?? getBoardHex3DCoords({ ...hex, altitude: 0 }),
      candidates,
      addonAim?.rotation ?? addonFreeRotation,
    )
    addonRotation = addonAim?.rotation ?? addonFreeRotation
  } else {
    addonAim = null
  }
  const original =
    store.boardPieces.find((bp) => bp.uid === dragged?.bp.uid) ?? dragged.bp
  const displayedLevel =
    store.cameraMode === 'birdsEye' && dragged.bp.uid !== NEW_UID
      ? getPieceDisplayedLevel(piece, original, {
          boardHexes: store.boardHexes,
          boardPieces: store.boardPieces,
        })
      : store.viewingLevel
  const policy = getPlacementPolicy(store.cameraMode, displayedLevel)
  // Aim a single attachment at the selected edge midpoint for target resolution.
  let aimPoint = worldPoint
  if (
    piece.id === Pieces.battlement &&
    dragged.members.length === 1 &&
    worldPoint
  ) {
    const board = {
      boardHexes: store.boardHexes,
      boardPieces: store.boardPieces,
      hexMap: store.hexMap,
      setsUsed: store.hexMap.setsUsed,
    }
    const grabOffset =
      state.phase === 'dragging' ? state.grabOffset : { q: 0, r: 0, s: 0 }
    const dropHex = getDropPointerHex(hex, grabOffset, store.boardHexes)
    battlementAim = aimBattlementEdge(
      battlementAim,
      dropHex,
      worldPoint,
      getBattlementOuterEdges(
        dropHex,
        board,
        policy,
        dragged.bp.uid === NEW_UID ? undefined : dragged.bp.uid,
      ),
      normalizeRotationSteps(dragged.bp.rotation + rotationSteps),
    )
    rotationSteps = normalizeRotationSteps(
      battlementAim.rotation - dragged.bp.rotation,
    )
    aimPoint = getHexEdgeMidpoint(dropHex, battlementAim.rotation)
  } else if (
    piece.id === Pieces.fortressBanner &&
    dragged.members.length === 1 &&
    worldPoint
  ) {
    addonRotation = getFortressBannerEdge(
      hex,
      worldPoint,
      dragged.bp.rotation + rotationSteps,
      store,
      policy,
    )
    aimPoint = getHexEdgeMidpoint(hex, addonRotation)
  }
  const keyRotation = addonRotation ?? rotationSteps
  const key = `${getDragTargetKey(
    piece,
    dragged.bp,
    hex,
    aimPoint,
    dragged.members.length > 1,
  )}:rotation:${keyRotation}:${policy.mode}:${displayedLevel}`
  if (key === targetKey) return
  targetKey = key
  const { boardHexes, boardPieces, hexMap } = useBoundStore.getState()
  const grabOffset = state.phase === 'dragging' ? state.grabOffset : null
  if (!piece || !grabOffset) return
  const transformed = rotateDragMembers(
    dragged.members,
    dragged.bp.uid,
    grabOffset,
    rotationSteps,
  )
  const resolverPointerHex =
    piece.id === Pieces.ladder
      ? { ...hex, pieceRotation: transformed.bp.rotation }
      : hex
  const placementBoard = {
    boardHexes,
    boardPieces,
    hexMap,
    setsUsed: hexMap.setsUsed,
  }
  function evaluate(
    board: typeof placementBoard,
    piece: (typeof piecesSoFar)[string],
    bp: BoardPiece,
    pointerHex: BoardHex,
    grabOffset: CubeCoordinate,
    movingPieces: BoardPiece[],
    worldPoint?: { x: number; z: number },
    policy?: PlacementPolicy,
    laurAddonAim?: LaurAddonAim | null,
  ): DragTarget {
    if (bp.uid !== NEW_UID) {
      return evaluateDragTarget(
        board,
        piece,
        bp,
        pointerHex,
        grabOffset,
        movingPieces,
        worldPoint,
        policy,
        addonRotation,
        laurAddonAim ?? addonAim,
      )
    }
    const {
      resolution,
      evaluation,
      unsupported,
      unsupportedReason,
      automaticBases,
    } = getPlacementPreviewState(
      piece,
      pointerHex,
      addonRotation ?? bp.rotation,
      board,
      worldPoint,
      store.isOverlayPiecesFollowLand,
      policy,
      laurAddonAim ?? addonAim,
    )
    const grabbedHex = isPlacementBlocked(resolution)
      ? null
      : { ...resolution.coords, altitude: resolution.altitude }
    return {
      pointerHex,
      grabbedHex,
      resolution,
      evaluation,
      members: [
        {
          uid: bp.uid,
          bp,
          piece,
          resolution,
          evaluation,
          previewHex: grabbedHex ?? pointerHex,
          unsupported,
          unsupportedReason,
        },
        ...(automaticBases ?? []).map((base, index) => {
          const uid = `${NEW_UID}:base:${index}`
          return {
            uid,
            piece: base.piece,
            bp: {
              uid,
              inventoryID: base.piece.id,
              pieceCoords: base.coords,
              altitude: base.altitude,
              rotation: base.rotation,
            },
            resolution: base,
            evaluation: { ...evaluation, footprintHexes: [] },
            previewHex: { ...base.coords, altitude: base.altitude },
            unsupported,
          }
        }),
      ],
    }
  }
  const target = evaluate(
    placementBoard,
    piece,
    transformed.bp,
    resolverPointerHex,
    transformed.grabOffset,
    transformed.members,
    aimPoint,
    policy,
  )
  const isOffMap = (candidate: DragTarget) =>
    candidate.members.some((member) => member.evaluation.reason === 'offMap')
  const tableHexes = getBoundaryHexes(hexMap)
  if (allowBoundaryClamp && tableHexes && isOffMap(target)) {
    const point = worldPoint ?? getBoardHex3DCoords({ ...hex, altitude: 0 })
    const fittingCoords = findNearestFittingTableHex(
      tableHexes,
      point,
      (coords) => {
        const id = genBoardHexID({ ...coords, altitude: hex.altitude })
        const candidateHex =
          boardHexes[id] ??
          ({
            ...hex,
            ...coords,
            altitude: hex.altitude,
            id,
            pieceID: '',
            inventoryID: '',
            boardPieceUID: undefined,
          } satisfies BoardHex)
        const candidatePoint = getBoardHex3DCoords({
          ...coords,
          altitude: candidateHex.altitude,
        })
        const candidatePointerHex =
          piece.id === Pieces.ladder
            ? { ...candidateHex, pieceRotation: transformed.bp.rotation }
            : candidateHex
        return !isOffMap(
          evaluate(
            placementBoard,
            piece,
            transformed.bp,
            candidatePointerHex,
            transformed.grabOffset,
            transformed.members,
            candidatePoint,
            policy,
          ),
        )
      },
    )
    if (fittingCoords) {
      const id = genBoardHexID({
        ...fittingCoords,
        altitude: hex.altitude,
      })
      const fittingHex =
        boardHexes[id] ??
        ({
          ...hex,
          ...fittingCoords,
          altitude: hex.altitude,
          id,
          pieceID: '',
          inventoryID: '',
          boardPieceUID: undefined,
        } satisfies BoardHex)
      const fittingPoint = getBoardHex3DCoords({
        ...fittingCoords,
        altitude: fittingHex.altitude,
      })
      setTarget(fittingHex, fittingPoint, true, false)
      return
    }
    return
  }
  dragged.target = target
  const touchesBoundary =
    heldAtBoundary ||
    (tableHexes !== null &&
      target.members.some((member) =>
        footprintTouchesTableEdge(member.evaluation.footprintHexes, tableHexes),
      ))
  if (touchesBoundary && !atMapBoundary) {
    atMapBoundary = true
    edgeBumpKey += 1
    triggerHaptic('mapBorder', useBoundStore.getState().isVibrationEnabled)
  } else if (!touchesBoundary) {
    atMapBoundary = false
  }
  setPreview(dragged.target)
}

function setPreview(target: DragTarget | null) {
  if (!dragged) return
  useBoundStore.getState().setDragState(true, {
    ...getDragPreview(
      dragged.bp,
      target,
      state.phase === 'dragging' ? state.grabOffset : undefined,
    ),
    edgeBumpKey,
  })
}

export function commitMoveDecision(
  decision: Extract<DropDecision, { type: 'move' }>,
) {
  const moves = decision.moves ?? [
    {
      uid: decision.uid,
      newPieceCoords: decision.newPieceCoords,
      newAltitude: decision.newAltitude,
      newRotation: decision.newRotation,
      ...(decision.newEdgeId === undefined
        ? {}
        : { newEdgeId: decision.newEdgeId }),
    },
  ]
  const store = useBoundStore.getState()
  const movingStartZone = moves.some((move) =>
    isStartZoneBoardPiece(
      store.boardPieces.find((piece) => piece.uid === move.uid),
    ),
  )
  const movingGlyph = moves.some((move) =>
    isGlyphBoardPiece(
      store.boardPieces.find((piece) => piece.uid === move.uid),
    ),
  )
  store.movePieces({
    moves,
    ...(store.cameraMode === 'birdsEye' ? { preserveExactLevels: true } : {}),
  })
  triggerHaptic('piecePlaced', store.isVibrationEnabled)
  if (movingStartZone && !store.isShowStartZones) {
    enqueueSnackbar({
      message: START_ZONES_HIDDEN_MESSAGE,
      variant: 'info',
    })
  }
  if (movingGlyph && !store.isShowGlyphs) {
    enqueueSnackbar({
      message: GLYPHS_HIDDEN_MESSAGE,
      variant: 'info',
    })
  }
}

function drop(target: DragTarget | null) {
  if (!dragged) return
  if (dragged.bp.uid === NEW_UID) {
    if (target) {
      const piece = piecesSoFar[dragged.bp.inventoryID]
      const isAddon = Boolean(piece && isPortAddonPieceID(piece.id))
      if (isAddon) useBoundStore.getState().setLaurAddonAim(addonAim)
      placeFromGesture(
        dragged.bp.inventoryID,
        isAddon && !isPlacementBlocked(target.resolution)
          ? target.resolution.rotation
          : normalizeRotationSteps(dragged.bp.rotation + rotationSteps),
        target.pointerHex,
        dragged.targetWorldPoint,
      )
      if (isAddon) useBoundStore.getState().setLaurAddonAim(null)
    }
    return
  }
  const decision = decideDrop(dragged.bp.uid, target)
  if (decision.type === 'move') {
    commitMoveDecision(decision)
    return
  }
  if (decision.reason !== 'noTarget') {
    triggerHaptic(
      'placementRefused',
      useBoundStore.getState().isVibrationEnabled,
    )
  }
  if (decision.message) {
    enqueueSnackbar({
      message: decision.message,
      variant: 'warning',
      autoHideDuration: 5000,
    })
  }
}

function cancel(reason: DragCancelReason) {
  if (state.phase === 'idle') return
  lastCancelReason = reason
  dispatch({ type: 'cancel', reason })
  stopTouchDragPan(activePointerId ?? undefined)
  // keep listening for the release if it is still to come (Esc, blur), so
  // it can be swallowed; it ends the press as usual
  dragged = null
  dragPointerScreen = null
  targetKey = ''
  rotationSteps = 0
  addonAim = null
  addonFreeRotation = 0
  battlementAim = null
  wheelAccumulator = initialWheelRotationAccumulator
  unlistenWheel()
  // In this order: the camera stays off while the store has a drag
  useBoundStore.getState().setDragState(false, null)
  restoreCamera()
  if (!shouldSwallowRelease(state)) unlisten()
}

/** Ends a press: listeners off, camera back, preview gone. */
function end() {
  unlisten()
  dragged = null
  clearPendingLongPress()
  longPressPointerId = null
  clearLongPressHighlight()
  longPressMenu = null
  stopLongPressTracking()
  stopTouchDragPan(activePointerId ?? undefined)
  activePointerId = null
  activePointerType = ''
  cancelledForSecondPointer = false
  dragPointerScreen = null
  targetKey = ''
  rotationSteps = 0
  battlementAim = null
  wheelAccumulator = initialWheelRotationAccumulator
  // In this order, as in cancel(): the camera stays off while the store has a
  // drag, and after a quick click React never notices that there was one.
  if (useBoundStore.getState().isDraggingPiece) {
    useBoundStore.getState().setDragState(false, null)
  }
  restoreCamera()
}

function showWheelHint() {
  // A finger can't scroll a wheel or press a key while it drags.
  if (!dragged || activePointerType === 'touch') return
  const piece = piecesSoFar[dragged.bp.inventoryID]
  if (
    !piece ||
    !shouldShowWheelHint(piece, dragged.members.length, hasShownWheelHint)
  ) {
    return
  }
  hasShownWheelHint = true
  const rotationKeys = [
    rotationHotkeyLabels.previous,
    rotationHotkeyLabels.next,
  ].filter(Boolean)
  const keyHint = rotationKeys.length
    ? ` or press ${rotationKeys.join('/')} `
    : ' or use the rotate hotkeys '
  enqueueSnackbar({
    key: 'drag-rotate-wheel-hint',
    message: `Scroll the mouse wheel${keyHint}to rotate while you drag.`,
    variant: 'info',
    preventDuplicate: true,
    autoHideDuration: 5000,
  })
}
