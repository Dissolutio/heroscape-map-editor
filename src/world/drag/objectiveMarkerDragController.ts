import {
  sample,
  doubleTap,
  flickDown,
  type Tap,
  type Sample,
} from '../../data/buildGestures'
import { OBJECTIVE_MARKER_PEN_MODE } from '../../data/objectiveMarkerConstants'
import type { CameraControls } from '@react-three/drei'
import type { RootState, ThreeEvent } from '@react-three/fiber'
import type React from 'react'
import { enqueueSnackbar } from 'notistack'
import {
  getMarkerSurfaceMessage,
  getObjectiveMarkerPlacementStatus,
  type ObjectiveMarkerPlacementStatus,
} from '../../data/objectiveMarkerPlacement'
import { worldToCube } from '../../data/dragMove'
import { canSelectObjectiveMarker } from '../../data/objectiveMarkerVisibility'
import type { ObjectiveMarker } from '../../data/objectiveMarkers'
import { mapTableHexes } from '../../data/fitMapToPieces'
import {
  getMarkerTargetAltitude,
  getOverlayLevel,
} from '../../data/overlayLevels'
import { getPlacementPolicy } from '../../data/placement'
import useBoundStore from '../../store/store'
import type { BoardHex } from '../../types'
import { SELECT_PEN_MODE } from '../../types'
import {
  getPointerWorldPoint,
  isDragging,
  isDockDrop,
  isSecondFinger,
} from './dragController'
import {
  startTouchDragPan,
  stopTouchDragPan,
  updateTouchDragPan,
} from './touchDragPan'

const DRAG_TOLERANCE = 5

type MarkerDropTarget = {
  marker: ObjectiveMarker
  placement: ObjectiveMarkerPlacementStatus
}

let lastTap: Tap | undefined
let trail: Sample[] = []
let press: {
  rotation: ObjectiveMarker['rotation']
  uid: string
  pointerId: number
  x: number
  y: number
  dragging: boolean
  cancelled: boolean
  target: MarkerDropTarget | null
} | null = null
let cameraControlsRef: React.RefObject<CameraControls> | null = null
let getR3F: (() => RootState) | null = null
let hitThisMove = false
let cachedHexMap: object | null = null
let cachedMapHexIDs: ReadonlySet<string> = new Set()

export function registerObjectiveMarkerDragContext(
  controlsRef: React.RefObject<CameraControls>,
  get: () => RootState,
) {
  cameraControlsRef = controlsRef
  getR3F = get
  return () => {
    end()
    cameraControlsRef = null
    getR3F = null
  }
}

export const isPressingObjectiveMarker = () => press !== null

export function pressObjectiveMarkerForDrag(
  event: ThreeEvent<PointerEvent>,
  uid: string,
) {
  if (useBoundStore.getState().isTakingPicture) return
  event.stopPropagation()
  const markerState = useBoundStore.getState()
  if (
    event.button !== 0 ||
    press ||
    isDragging() ||
    isSecondFinger(event.nativeEvent) ||
    markerState.penMode !== SELECT_PEN_MODE ||
    !canSelectObjectiveMarker(
      uid,

      markerState.hexMap.objectiveMarkers ?? [],
      markerState.isShowObjectiveMarkers,
    )
  ) {
    return
  }
  if (!markerState.isMovePiecesEnabled) return

  trail = [sample(event.nativeEvent)]
  press = {
    rotation:
      markerState.hexMap.objectiveMarkers?.find((m) => m.uid === uid)
        ?.rotation ?? 0,
    uid,
    pointerId: event.nativeEvent.pointerId,
    x: event.nativeEvent.clientX,
    y: event.nativeEvent.clientY,
    dragging: false,
    cancelled: false,
    target: null,
  }
  if (cameraControlsRef?.current) cameraControlsRef.current.enabled = false
  clearPreview()
  listen()
}

export function reportObjectiveMarkerDragTarget(
  hex: BoardHex,
  event: ThreeEvent<PointerEvent>,
) {
  if (!press?.dragging || event.nativeEvent.pointerId !== press.pointerId) {
    return false
  }
  const state = useBoundStore.getState()
  if (!state.isShowObjectiveMarkers) {
    end()
    return false
  }
  const marker = state.hexMap.objectiveMarkers?.find(
    (item) => item.uid === press?.uid,
  )
  if (!marker) return false

  if (cachedHexMap !== state.hexMap) {
    cachedHexMap = state.hexMap
    cachedMapHexIDs = mapTableHexes(state.hexMap)
  }
  const candidate: ObjectiveMarker = {
    ...marker,
    rotation: press.rotation,
    anchor: {
      q: hex.q,
      r: hex.r,
      s: hex.s,
      altitude: getMarkerTargetAltitude(
        getPlacementPolicy(
          state.cameraMode,
          getOverlayLevel(marker.anchor.altitude),
        ),
        hex.altitude,
        hex,
        state.boardHexes,
      ),
    },
  }
  preview(candidate)
  hitThisMove = true
  event.stopPropagation()
  return true
}

function preview(candidate: ObjectiveMarker) {
  if (!press) return
  const state = useBoundStore.getState()
  const placement = getObjectiveMarkerPlacementStatus({
    marker: candidate,
    boardHexes: state.boardHexes,
    mapHexIDs: cachedMapHexIDs,
    hexMap: state.hexMap,
    markers: state.hexMap.objectiveMarkers ?? [],
    boardPieces: state.boardPieces,
    followLand: state.isOverlayPiecesFollowLand,
  })
  const previous = press.target
  if (
    !previous ||
    previous.marker.rotation !== candidate.rotation ||
    previous.marker.anchor.q !== candidate.anchor.q ||
    previous.marker.anchor.r !== candidate.anchor.r ||
    previous.marker.anchor.s !== candidate.anchor.s ||
    previous.marker.anchor.altitude !== candidate.anchor.altitude ||
    previous.placement.status !== placement.status ||
    (previous.placement.status === 'blocked' &&
      placement.status === 'blocked' &&
      previous.placement.reason !== placement.reason)
  ) {
    press.target = { marker: candidate, placement }
    state.setObjectiveMarkerDragPreview({
      marker: candidate,
      status: placement.status,
      ...(placement.status === 'blocked' ? { reason: placement.reason } : {}),
    })
  }
}

function isCanvasEvent(event: Event) {
  const canvas = getR3F?.().gl.domElement
  return (
    !!canvas && event.target instanceof Node && canvas.contains(event.target)
  )
}

function onWindowPointerMoveCapture(event: PointerEvent) {
  if (!press) return
  if (event.pointerId !== press.pointerId || press.cancelled) return
  if (!useBoundStore.getState().isShowObjectiveMarkers) {
    end()
    return
  }
  trail = trail.filter((p) => event.timeStamp - p.t <= 110)
  trail.push(sample(event))
  hitThisMove = false
  if (
    !press.dragging &&
    Math.hypot(event.clientX - press.x, event.clientY - press.y) >=
      DRAG_TOLERANCE
  ) {
    press.dragging = true
    forgetStoppedHovers()
    if (event.pointerType === 'touch' && cameraControlsRef?.current && getR3F) {
      startTouchDragPan({
        pointerId: event.pointerId,
        origin: { x: press.x, y: press.y },
        current: { x: event.clientX, y: event.clientY },
        canvas: getR3F().gl.domElement,
        controls: cameraControlsRef.current,
        get: getR3F,
        getHexMap: () => useBoundStore.getState().hexMap,
        resisted: useBoundStore.getState().isCameraDisabled,
        onError: () => {
          if (!press) return
          press.cancelled = true
          press.dragging = false
          press.target = null
          clearPreview()
          restoreCamera()
        },
        topOffsetPx: 0,
      })
    }
    const state = useBoundStore.getState()
    const marker = state.hexMap.objectiveMarkers?.find(
      (item) => item.uid === press?.uid,
    )
    if (
      marker &&
      state.cameraMode === 'birdsEye' &&
      state.birdsEyeLook === 'flatTiles'
    ) {
      preview({ ...marker, rotation: press.rotation })
    }
  }
  if (press.dragging && event.pointerType === 'touch') {
    updateTouchDragPan(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    })
  }
}

function onWindowPointerMove(event: PointerEvent) {
  if (press?.pointerId !== event.pointerId || !press?.dragging || hitThisMove)
    return
  const state = useBoundStore.getState()
  const isFlatBirdsEye =
    state.cameraMode === 'birdsEye' && state.birdsEyeLook === 'flatTiles'
  if (!isFlatBirdsEye) {
    if (state.objectiveMarkerDragPreview) {
      press.target = null
      clearPreview()
    }
    return
  }
  const marker = state.hexMap.objectiveMarkers?.find(
    (item) => item.uid === press?.uid,
  )
  const point = getPointerWorldPoint(event)
  if (!marker || !point) return
  const coords = worldToCube(point.x, point.z)
  preview({
    ...marker,
    rotation: press.rotation,
    anchor: {
      ...coords,
      altitude: getMarkerTargetAltitude(
        getPlacementPolicy(
          state.cameraMode,
          getOverlayLevel(marker.anchor.altitude),
        ),
        marker.anchor.altitude,
        coords,
        state.boardHexes,
      ),
    },
  })
}

function forgetStoppedHovers() {
  const hovered = getR3F?.().internal.hovered
  if (!hovered) return
  for (const entry of hovered.values()) {
    ;(entry as { stopped?: boolean }).stopped = false
  }
}

function onWindowPointerUpCapture(event: PointerEvent) {
  if (!press || event.pointerId !== press.pointerId || event.button !== 0) {
    return
  }
  const current = press
  if (current.cancelled) {
    event.preventDefault()
    event.stopPropagation()
    swallowNextClick()
    end()
    return
  }
  const tap = { ...sample(event), id: current.uid }
  const removing = current.dragging
    ? isDockDrop(event) || flickDown(trail[0], tap)
    : doubleTap(lastTap, tap)
  lastTap = current.dragging || removing ? undefined : tap
  if (removing) {
    event.preventDefault()
    event.stopPropagation()
    window.dispatchEvent(
      new CustomEvent('dock-return', {
        detail: { ...tap, id: OBJECTIVE_MARKER_PEN_MODE, index: 0 },
      }),
    )
    useBoundStore.getState().removeObjectiveMarker(current.uid)
    swallowNextClick()
    end()
    return
  }
  if (current.dragging) {
    event.preventDefault()
    event.stopPropagation()
    if (
      useBoundStore.getState().isShowObjectiveMarkers &&
      isCanvasEvent(event) &&
      current.target &&
      current.target.placement.status !== 'blocked'
    ) {
      useBoundStore
        .getState()
        .moveObjectiveMarker(
          current.uid,
          current.target.marker.anchor,
          current.rotation,
        )
    } else if (
      useBoundStore.getState().cameraMode === 'birdsEye' &&
      isCanvasEvent(event) &&
      current.target?.placement.status === 'blocked'
    ) {
      enqueueSnackbar({
        message:
          current.target.placement.reason === 'coordinateLimit'
            ? 'That marker is beyond the safe coordinate limit for infinite maps.'
            : current.target.placement.reason === 'outOfBounds'
              ? 'That marker would hang off the edge of the map.'
              : getMarkerSurfaceMessage('birdsEye'),
        variant: 'warning',
        autoHideDuration: 2500,
      })
    }
    swallowNextClick()
  }
  end()
}

function onWindowPointerCancel(event: PointerEvent) {
  if (press?.pointerId !== event.pointerId) return
  if (press.cancelled) {
    event.preventDefault()
    event.stopPropagation()
    swallowNextClick()
  }
  end()
}

function turn(direction: number) {
  if (!press?.dragging) return
  press.rotation = ((press.rotation + direction + 6) %
    6) as ObjectiveMarker['rotation']
  if (press.target)
    preview({ ...press.target.marker, rotation: press.rotation })
}
function wheel(event: WheelEvent) {
  if (!press?.dragging || !event.deltaY) return
  event.preventDefault()
  event.stopImmediatePropagation()
  turn(Math.sign(event.deltaY))
}
function onWindowKeyDownCapture(event: KeyboardEvent) {
  if (
    press?.dragging &&
    event.key.toLowerCase() === 'r' &&
    !event.ctrlKey &&
    !event.metaKey
  ) {
    event.preventDefault()
    event.stopImmediatePropagation()
    if (!event.repeat) turn(event.shiftKey ? -1 : 1)
    return
  }
  if (!press || event.key !== 'Escape') return
  event.preventDefault()
  event.stopPropagation()
  end()
}

function onWindowBlur() {
  end()
}

function onWindowPointerDownCapture(event: PointerEvent) {
  if (
    press &&
    event.pointerType === 'touch' &&
    event.pointerId !== press.pointerId
  ) {
    event.preventDefault()
    event.stopPropagation()
    if (press.dragging) {
      turn(1)
      return
    }
    press.cancelled = true
    restoreCamera()
  }
  if (!press && swallowingClick) stopSwallowingClicks()
}

let swallowingClick = false

function onWindowClickCapture(event: MouseEvent) {
  event.stopPropagation()
  stopSwallowingClicks()
}

function swallowNextClick() {
  if (swallowingClick) return
  swallowingClick = true
  window.addEventListener('click', onWindowClickCapture, true)
  window.addEventListener('pointerdown', onWindowPointerDownCapture, true)
}

function stopSwallowingClicks() {
  if (!swallowingClick) return
  swallowingClick = false
  window.removeEventListener('click', onWindowClickCapture, true)
  window.removeEventListener('pointerdown', onWindowPointerDownCapture, true)
}

function listen() {
  window.addEventListener('wheel', wheel, { capture: true, passive: false })
  window.addEventListener('pointermove', onWindowPointerMoveCapture, true)
  window.addEventListener('pointermove', onWindowPointerMove)
  window.addEventListener('pointerup', onWindowPointerUpCapture, true)
  window.addEventListener('pointercancel', onWindowPointerCancel)
  window.addEventListener('pointerdown', onWindowPointerDownCapture, true)
  window.addEventListener('keydown', onWindowKeyDownCapture, true)
  window.addEventListener('blur', onWindowBlur)
  const canvas = getR3F?.().gl.domElement
  canvas?.addEventListener('lostpointercapture', onCanvasLostPointerCapture)
}

function unlisten() {
  window.removeEventListener('wheel', wheel, true)
  window.removeEventListener('pointermove', onWindowPointerMoveCapture, true)
  window.removeEventListener('pointermove', onWindowPointerMove)
  window.removeEventListener('pointerup', onWindowPointerUpCapture, true)
  window.removeEventListener('pointercancel', onWindowPointerCancel)
  window.removeEventListener('pointerdown', onWindowPointerDownCapture, true)
  window.removeEventListener('keydown', onWindowKeyDownCapture, true)
  window.removeEventListener('blur', onWindowBlur)
  const canvas = getR3F?.().gl.domElement
  canvas?.removeEventListener('lostpointercapture', onCanvasLostPointerCapture)
}

function onCanvasLostPointerCapture(event: PointerEvent) {
  if (press?.pointerId === event.pointerId && !press.cancelled) end()
}

function restoreCamera() {
  const { isCameraDisabled, isTakingPicture, isDraggingPiece } =
    useBoundStore.getState()
  if (cameraControlsRef?.current) {
    cameraControlsRef.current.enabled = !(
      (isCameraDisabled && !isTakingPicture) ||
      isDraggingPiece
    )
  }
}

function end() {
  if (!press) return
  const pointerId = press.pointerId
  press = null
  stopTouchDragPan(pointerId)
  unlisten()
  restoreCamera()
  clearPreview()
}

function clearPreview() {
  const state = useBoundStore.getState()
  if (state.objectiveMarkerDragPreview) {
    state.setObjectiveMarkerDragPreview(null)
  }
}
