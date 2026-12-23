import type { CameraControls } from '@react-three/drei'
import type { RootState } from '@react-three/fiber'
import type React from 'react'
import { Plane, Raycaster, Vector2, Vector3 } from 'three'
import { mapTableHexes } from '../../data/fitMapToPieces'
import useBoundStore from '../../store/store'
import type { HexMap } from '../../types'
import { HEXGRID_HEX_APOTHEM, HEXGRID_HEX_RADIUS } from '../../utils/constants'
import { triggerHaptic } from '../../utils/haptics'
import { getBoardHex3DCoords, genBoardHexID } from '../../utils/map-utils'

export const TOUCH_DRAG_EDGE_ZONE_PX = 56
export const TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND = 360
export const TOUCH_DRAG_LOCKED_SPEED_SCALE = 0.2
export const TOUCH_DRAG_EDGE_JITTER_PX = 4
export const TOUCH_DRAG_PIECE_OFFSET_PX = 64
const CAMERA_RETURN_DURATION_MS = 320
/** A frame that took longer (a stall, a hidden tab) pans no further than this. */
export const TOUCH_DRAG_MAX_FRAME_SECONDS = 0.25

type Point = { x: number; y: number }
type Viewport = { width: number; height: number }
export type TouchPanEdge = 'left' | 'right' | 'top' | 'bottom'
type Edge = TouchPanEdge
type EdgeState = { active: boolean; furthest: number }

export type TouchEdgePanState = {
  previous: Point
  current: Point
  topOffsetPx: number
  edges: Record<Edge, EdgeState>
}

export type TouchEdgePanSpeed = Point

type ScreenBounds = {
  left: number
  right: number
  top: number
  bottom: number
}

type TablePoint = { x: number; z: number }

type ActiveTouchPan = {
  pointerId: number
  canvas: HTMLCanvasElement
  controls: CameraControls
  get: () => RootState
  state: TouchEdgePanState
  tableBoundary: TablePoint[]
  onError: () => void
  frame: number | null
  previousFrameTime: number | null
  style: HTMLStyleElement
  hadIsolationClass: boolean
  previousOverscrollBehavior: string
  resisted: boolean
  initialPosition: Vector3 | null
  initialTarget: Vector3 | null
  hasMoved: boolean
  resistanceStarted: boolean
}

const edges: Edge[] = ['left', 'right', 'top', 'bottom']
const neighbors = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
] as const
const hexCorners = [
  [0, -HEXGRID_HEX_RADIUS],
  [HEXGRID_HEX_APOTHEM, -HEXGRID_HEX_RADIUS / 2],
  [HEXGRID_HEX_APOTHEM, HEXGRID_HEX_RADIUS / 2],
  [0, HEXGRID_HEX_RADIUS],
  [-HEXGRID_HEX_APOTHEM, HEXGRID_HEX_RADIUS / 2],
  [-HEXGRID_HEX_APOTHEM, -HEXGRID_HEX_RADIUS / 2],
] as const

let activePan: ActiveTouchPan | null = null
let cameraReturnFrame: number | null = null
const panRaycaster = new Raycaster()
const panPointerNdc = new Vector2()
const panPlane = new Plane(new Vector3(0, 1, 0), 0)
const panOrigin = new Vector3()
const panOffset = new Vector3()
const panPosition = new Vector3()
const panTarget = new Vector3()
const panProjectedPoint = new Vector3()
let resistanceActive = false

export function isTouchDragPanResisting() {
  return resistanceActive
}

function setResistanceEdges(activeEdges: Edge[]) {
  resistanceActive = activeEdges.length > 0
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (resistanceActive) {
    root.dataset.cameraResistanceEdge = activeEdges.join(' ')
  } else {
    delete root.dataset.cameraResistanceEdge
  }
}

const edgeCoordinate = (edge: Edge, point: Point, offset: number) => {
  if (edge === 'top') return point.y - offset
  if (edge === 'bottom') return point.y
  return point.x
}

const isInEdgeZone = (
  edge: Edge,
  point: Point,
  viewport: Viewport,
  topOffsetPx: number,
) => {
  if (edge === 'left') return point.x <= TOUCH_DRAG_EDGE_ZONE_PX
  if (edge === 'right') {
    return viewport.width - point.x <= TOUCH_DRAG_EDGE_ZONE_PX
  }
  if (edge === 'top') {
    return point.y - topOffsetPx <= TOUCH_DRAG_EDGE_ZONE_PX
  }
  return viewport.height - point.y <= TOUCH_DRAG_EDGE_ZONE_PX
}

const isMovingOutward = (edge: Edge, previous: Point, current: Point) => {
  if (edge === 'left') return current.x < previous.x
  if (edge === 'right') return current.x > previous.x
  if (edge === 'top') return current.y < previous.y
  return current.y > previous.y
}

const isMovingInwardPastJitter = (
  edge: Edge,
  coordinate: number,
  furthest: number,
) => {
  if (edge === 'left' || edge === 'top') {
    return coordinate > furthest + TOUCH_DRAG_EDGE_JITTER_PX
  }
  return coordinate < furthest - TOUCH_DRAG_EDGE_JITTER_PX
}

export function createTouchEdgePanState(
  initial: Point,
  topOffsetPx = TOUCH_DRAG_PIECE_OFFSET_PX,
): TouchEdgePanState {
  const y = initial.y - topOffsetPx
  return {
    previous: initial,
    current: initial,
    topOffsetPx,
    edges: {
      left: { active: false, furthest: initial.x },
      right: { active: false, furthest: initial.x },
      top: { active: false, furthest: y },
      bottom: { active: false, furthest: initial.y },
    },
  }
}

export function advanceTouchEdgePanState(
  state: TouchEdgePanState,
  current: Point,
  viewport: Viewport,
): TouchEdgePanState {
  const nextEdges = { ...state.edges }
  for (const edge of edges) {
    const edgeState = nextEdges[edge]
    const coordinate = edgeCoordinate(edge, current, state.topOffsetPx)
    if (edgeState.active) {
      if (isMovingInwardPastJitter(edge, coordinate, edgeState.furthest)) {
        nextEdges[edge] = { active: false, furthest: coordinate }
      } else if (
        edge === 'left' || edge === 'top'
          ? coordinate < edgeState.furthest
          : coordinate > edgeState.furthest
      ) {
        nextEdges[edge] = { ...edgeState, furthest: coordinate }
      }
    } else if (
      isInEdgeZone(edge, current, viewport, state.topOffsetPx) &&
      isMovingOutward(edge, state.previous, current)
    ) {
      nextEdges[edge] = { active: true, furthest: coordinate }
    } else {
      nextEdges[edge] = { active: false, furthest: coordinate }
    }
  }
  return {
    previous: current,
    current,
    topOffsetPx: state.topOffsetPx,
    edges: nextEdges,
  }
}

const smoothEdgeSpeed = (distanceFromEdge: number) => {
  const progress = Math.max(
    0,
    Math.min(
      1,
      (TOUCH_DRAG_EDGE_ZONE_PX - distanceFromEdge) / TOUCH_DRAG_EDGE_ZONE_PX,
    ),
  )
  return (
    TOUCH_DRAG_MAX_SPEED_PX_PER_SECOND *
    progress *
    progress *
    (3 - 2 * progress)
  )
}

export function getTouchEdgePanSpeed(
  state: TouchEdgePanState,
  viewport: Viewport,
): TouchEdgePanSpeed {
  const { current, edges: activeEdges } = state
  const speed = { x: 0, y: 0 }
  if (activeEdges.left.active) {
    speed.x -= smoothEdgeSpeed(current.x)
  }
  if (activeEdges.right.active) {
    speed.x += smoothEdgeSpeed(viewport.width - current.x)
  }
  if (activeEdges.top.active) {
    speed.y -= smoothEdgeSpeed(current.y - state.topOffsetPx)
  }
  if (activeEdges.bottom.active) {
    speed.y += smoothEdgeSpeed(viewport.height - current.y)
  }
  return speed
}

export function scaleTouchEdgePanSpeedForResistance(
  speed: TouchEdgePanSpeed,
  resisted: boolean,
): TouchEdgePanSpeed {
  if (!resisted) return speed
  return {
    x: speed.x * TOUCH_DRAG_LOCKED_SPEED_SCALE,
    y: speed.y * TOUCH_DRAG_LOCKED_SPEED_SCALE,
  }
}

export function getTouchEdgePanDistance(
  speed: TouchEdgePanSpeed,
  elapsedSeconds: number,
): Point {
  return {
    x: speed.x * elapsedSeconds,
    y: speed.y * elapsedSeconds,
  }
}

export function limitTouchEdgePanAtBounds(
  speed: TouchEdgePanSpeed,
  bounds: ScreenBounds,
  center: Point,
  elapsedSeconds: number,
): TouchEdgePanSpeed {
  if (elapsedSeconds <= 0) return speed
  const limitAxis = (velocity: number, distance: number): number => {
    if (velocity === 0 || distance <= 0) return 0
    const requestedDistance = Math.abs(velocity) * elapsedSeconds
    return requestedDistance > distance
      ? Math.sign(velocity) * (distance / elapsedSeconds)
      : velocity
  }
  return {
    x:
      speed.x < 0
        ? limitAxis(speed.x, center.x - bounds.left)
        : limitAxis(speed.x, bounds.right - center.x),
    y:
      speed.y < 0
        ? limitAxis(speed.y, center.y - bounds.top)
        : limitAxis(speed.y, bounds.bottom - center.y),
  }
}

/** Seconds to pan for in this frame; 0 on the first frame after a pause. */
export function getTouchEdgePanElapsedSeconds(
  previousFrameTime: number | null,
  time: number,
) {
  if (previousFrameTime === null) return 0
  return Math.min(
    TOUCH_DRAG_MAX_FRAME_SECONDS,
    Math.max(0, (time - previousFrameTime) / 1000),
  )
}

function getTableBoundary(hexMap: HexMap): TablePoint[] {
  if (hexMap.shape === 'infinite') return []
  const mapHexes = mapTableHexes(hexMap)
  const boundary: TablePoint[] = []
  for (const id of mapHexes) {
    const [altitude, q, r] = id.split('~').map(Number)
    if (altitude !== 0 || q === undefined || r === undefined) continue
    const isBoundary = neighbors.some(
      ([dq, dr]) =>
        !mapHexes.has(
          genBoardHexID({
            q: q + dq,
            r: r + dr,
            s: -q - r - dq - dr,
            altitude: 0,
          }),
        ),
    )
    if (!isBoundary) continue
    const center = getBoardHex3DCoords({
      q,
      r,
      s: -q - r,
      altitude: 0,
    })
    for (const [dx, dz] of hexCorners) {
      boundary.push({ x: center.x + dx, z: center.z + dz })
    }
  }
  return boundary
}

function getMapScreenBounds(pan: ActiveTouchPan): ScreenBounds | null {
  if (pan.tableBoundary.length === 0) return null
  const { camera } = pan.get()
  const rect = pan.canvas.getBoundingClientRect()
  camera.updateMatrixWorld()
  const bounds: ScreenBounds = {
    left: Number.POSITIVE_INFINITY,
    right: Number.NEGATIVE_INFINITY,
    top: Number.POSITIVE_INFINITY,
    bottom: Number.NEGATIVE_INFINITY,
  }
  for (const point of pan.tableBoundary) {
    panProjectedPoint.set(point.x, 0, point.z).project(camera)
    const x = ((panProjectedPoint.x + 1) / 2) * rect.width
    const y = ((1 - panProjectedPoint.y) / 2) * rect.height
    bounds.left = Math.min(bounds.left, x)
    bounds.right = Math.max(bounds.right, x)
    bounds.top = Math.min(bounds.top, y)
    bounds.bottom = Math.max(bounds.bottom, y)
  }
  return bounds
}

function getTableTranslation(
  pan: ActiveTouchPan,
  pixelX: number,
  pixelY: number,
): { x: number; z: number } | null {
  const rect = pan.canvas.getBoundingClientRect()
  if (!rect.width || !rect.height) return null
  const { camera } = pan.get()
  panTarget.copy(pan.controls.getTarget(panTarget, false))
  panPlane.constant = -panTarget.y
  const getPlanePoint = (x: number, y: number, target: Vector3) => {
    panRaycaster.setFromCamera(panPointerNdc.set(x, y), camera)
    return panRaycaster.ray.intersectPlane(panPlane, target)
  }
  if (!getPlanePoint(0, 0, panOrigin)) return null
  let dx = 0
  let dz = 0
  if (pixelX !== 0) {
    const xPoint = getPlanePoint(2 / rect.width, 0, panOffset)
    if (!xPoint) return null
    dx += (xPoint.x - panOrigin.x) * pixelX
    dz += (xPoint.z - panOrigin.z) * pixelX
  }
  if (pixelY !== 0) {
    const yPoint = getPlanePoint(0, -2 / rect.height, panOffset)
    if (!yPoint) return null
    dx += (yPoint.x - panOrigin.x) * pixelY
    dz += (yPoint.z - panOrigin.z) * pixelY
  }
  return { x: dx, z: dz }
}

function isolatePage(pan: ActiveTouchPan) {
  pan.hadIsolationClass = document.documentElement.classList.contains(
    'touch-drag-isolated',
  )
  document.documentElement.classList.add('touch-drag-isolated')
  pan.previousOverscrollBehavior =
    document.documentElement.style.overscrollBehavior
  document.documentElement.style.overscrollBehavior = 'none'
  pan.style = document.createElement('style')
  pan.style.textContent =
    'html.touch-drag-isolated * { pointer-events: none !important; } html.touch-drag-isolated canvas { pointer-events: auto !important; }'
  document.head.append(pan.style)
}

function restorePage(pan: ActiveTouchPan) {
  pan.style.remove()
  if (!pan.hadIsolationClass) {
    document.documentElement.classList.remove('touch-drag-isolated')
  }
  document.documentElement.style.overscrollBehavior =
    pan.previousOverscrollBehavior
}

function returnCameraToStart(
  pan: ActiveTouchPan,
  endPosition: Vector3,
  endTarget: Vector3,
) {
  const startPosition = pan.get().camera.position.clone()
  const startTarget = pan.controls.getTarget(new Vector3(), false)
  const position = new Vector3()
  const target = new Vector3()
  const startedAt = performance.now()
  const animate = (time: number) => {
    cameraReturnFrame = null
    const progress = Math.min(1, (time - startedAt) / CAMERA_RETURN_DURATION_MS)
    const eased = progress * progress * (3 - 2 * progress)
    position.lerpVectors(startPosition, endPosition, eased)
    target.lerpVectors(startTarget, endTarget, eased)
    void pan.controls.setLookAt(
      position.x,
      position.y,
      position.z,
      target.x,
      target.y,
      target.z,
      false,
    )
    pan.controls.update(0)
    pan.get().invalidate()
    if (progress < 1) cameraReturnFrame = window.requestAnimationFrame(animate)
  }
  cameraReturnFrame = window.requestAnimationFrame(animate)
}

function requestPanFrame(pan: ActiveTouchPan) {
  if (pan.frame !== null || activePan !== pan) return
  pan.frame = window.requestAnimationFrame((time) => {
    pan.frame = null
    if (activePan !== pan) return
    try {
      runPanFrame(pan, time)
    } catch {
      pan.onError()
      stopTouchDragPan(pan.pointerId)
    }
  })
}

function runPanFrame(pan: ActiveTouchPan, time: number) {
  if (activePan !== pan) return
  const elapsedSeconds = getTouchEdgePanElapsedSeconds(
    pan.previousFrameTime,
    time,
  )
  pan.previousFrameTime = time
  if (elapsedSeconds <= 0) {
    requestPanFrame(pan)
    return
  }
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  let speed = scaleTouchEdgePanSpeedForResistance(
    getTouchEdgePanSpeed(pan.state, viewport),
    pan.resisted,
  )
  if (pan.tableBoundary.length > 0) {
    const bounds = getMapScreenBounds(pan)
    if (bounds) {
      const rect = pan.canvas.getBoundingClientRect()
      speed = limitTouchEdgePanAtBounds(
        speed,
        bounds,
        { x: rect.width / 2, y: rect.height / 2 },
        elapsedSeconds,
      )
    }
  }
  const pixelDistance = getTouchEdgePanDistance(speed, elapsedSeconds)
  const delta = getTableTranslation(pan, pixelDistance.x, pixelDistance.y)
  if (delta && (delta.x !== 0 || delta.z !== 0)) {
    pan.hasMoved = true
    panPosition.copy(pan.get().camera.position)
    panTarget.copy(pan.controls.getTarget(panTarget, false))
    void pan.controls.setLookAt(
      panPosition.x + delta.x,
      panPosition.y,
      panPosition.z + delta.z,
      panTarget.x + delta.x,
      panTarget.y,
      panTarget.z + delta.z,
      false,
    )
    pan.controls.update(0)
    pan.get().invalidate()
    pan.get().events.update?.()
    requestPanFrame(pan)
  } else {
    // Stopped at the map's edge: the wait must not count when it starts again
    pan.previousFrameTime = null
  }
}

export function startTouchDragPan({
  pointerId,
  origin,
  current,
  canvas,
  controls,
  get,
  getHexMap,
  onError,
  resisted = false,
  topOffsetPx = TOUCH_DRAG_PIECE_OFFSET_PX,
}: {
  pointerId: number
  origin: Point
  current: Point
  canvas: HTMLCanvasElement
  controls: CameraControls
  get: () => RootState
  getHexMap: () => HexMap
  onError: () => void
  resisted?: boolean
  topOffsetPx?: number
}) {
  stopTouchDragPan()
  if (cameraReturnFrame !== null) {
    window.cancelAnimationFrame(cameraReturnFrame)
    cameraReturnFrame = null
  }
  const pan: ActiveTouchPan = {
    pointerId,
    canvas,
    controls,
    get,
    state: createTouchEdgePanState(origin, topOffsetPx),
    tableBoundary: [],
    onError,
    frame: null,
    previousFrameTime: null,
    style: document.createElement('style'),
    hadIsolationClass: false,
    previousOverscrollBehavior: '',
    resisted,
    initialPosition: null,
    initialTarget: null,
    hasMoved: false,
    resistanceStarted: false,
  }
  activePan = pan
  try {
    pan.tableBoundary = getTableBoundary(getHexMap())
    isolatePage(pan)
    canvas.setPointerCapture(pointerId)
    updateTouchDragPan(pointerId, current)
  } catch {
    onError()
    stopTouchDragPan(pointerId)
  }
}

export function updateTouchDragPan(pointerId: number, point: Point) {
  const pan = activePan
  if (!pan || pan.pointerId !== pointerId) return
  pan.state = advanceTouchEdgePanState(pan.state, point, {
    width: window.innerWidth,
    height: window.innerHeight,
  })
  const activeEdges = pan.resisted
    ? edges.filter((edge) => pan.state.edges[edge].active)
    : []
  setResistanceEdges(activeEdges)
  const speed = scaleTouchEdgePanSpeedForResistance(
    getTouchEdgePanSpeed(pan.state, {
      width: window.innerWidth,
      height: window.innerHeight,
    }),
    pan.resisted,
  )
  if (
    pan.resisted &&
    !pan.resistanceStarted &&
    (speed.x !== 0 || speed.y !== 0)
  ) {
    pan.resistanceStarted = true
    pan.initialTarget = pan.controls.getTarget(new Vector3(), false)
    pan.initialPosition = pan.get().camera.position.clone()
    triggerHaptic(
      'cameraResistance',
      useBoundStore.getState().isVibrationEnabled,
    )
  }
  if (speed.x !== 0 || speed.y !== 0) requestPanFrame(pan)
  else if (pan.frame !== null) {
    window.cancelAnimationFrame(pan.frame)
    pan.frame = null
    pan.previousFrameTime = null
  }
}

export function stopTouchDragPan(pointerId?: number) {
  const pan = activePan
  if (!pan || (pointerId !== undefined && pan.pointerId !== pointerId)) return
  activePan = null
  setResistanceEdges([])
  if (pan.frame !== null) window.cancelAnimationFrame(pan.frame)
  if (pan.canvas.hasPointerCapture(pan.pointerId)) {
    try {
      pan.canvas.releasePointerCapture(pan.pointerId)
    } catch {
      // The browser may already have released capture.
    }
  }
  restorePage(pan)
  if (
    pan.resisted &&
    pan.hasMoved &&
    pan.initialPosition &&
    pan.initialTarget
  ) {
    returnCameraToStart(pan, pan.initialPosition, pan.initialTarget)
  }
}
