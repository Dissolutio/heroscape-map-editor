import { useThree } from '@react-three/fiber'
import { useEffect, type CSSProperties } from 'react'
import {
  Box3,
  Raycaster,
  Vector2,
  Vector3,
  type Camera,
  type Scene,
} from 'three'
import {
  classifyBirdsEyeLevel,
  getBirdsEyeDisplayedLevels,
} from '../data/birdsEyeVisibility'
import { worldToCube } from '../data/dragMove'
import { piecesSoFar } from '../data/pieces'
import {
  findVoidMatAtTableHex,
  getVoidMatHexes,
  isVoidMatPieceID,
} from '../data/voidMat'
import { getSeatedGroupUIDs } from '../data/seatedObstacles'
import { getVisibleSelectionPieces } from '../selection/selectionMenuActions'
import useBoundStore from '../store/store'
import { HexTerrain, PICK_PEN_MODE } from '../types'
import { CLICK_DRAG_TOLERANCE_PX } from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'
import {
  addBoxSelectionGroups,
  getBoxSelectionMode,
  hasAdditionalNonTouchButtons,
  getPieceUIDsInRectangle,
  normalizeScreenRectangle,
  removeBoxSelectionGroups,
  type BoxSelectionMode,
  type BoxSelectionCandidate,
  type ScreenPoint,
  type ScreenRectangle,
} from './boxSelection'
import {
  filterBirdsEyeIntersections,
  getBirdsEyeIntersectionPieceUID,
} from './birdsEyePicking'
import {
  createBoxSelectionRenderResources,
  disposeBoxSelectionRenderResources,
  getProjectedPieceTriangles,
  renderVisiblePieceUIDsInRectangle,
} from './boxSelectionRendering'

export const overlayStyle: CSSProperties = {
  position: 'fixed',
  zIndex: 5,
  overflow: 'hidden',
  pointerEvents: 'none',
  display: 'none',
}

export const boxStyle: CSSProperties = {
  position: 'absolute',
  border: '1px solid var(--primary)',
  background: 'color-mix(in srgb, var(--primary) 16%, transparent)',
  boxSizing: 'border-box',
}

const xrayBoxStyle: CSSProperties = {
  borderStyle: 'dashed',
  background: 'color-mix(in srgb, var(--secondary) 10%, transparent)',
}

export const deselectBoxStyle: CSSProperties = {
  borderColor: 'var(--destructive)',
  background: 'color-mix(in srgb, var(--destructive) 14%, transparent)',
}

const previewStyle: CSSProperties = {
  position: 'absolute',
  width: '10px',
  height: '10px',
  border: '2px solid var(--primary)',
  borderRadius: '50%',
  background: 'color-mix(in srgb, var(--primary) 30%, transparent)',
  boxSizing: 'border-box',
  transform: 'translate(-50%, -50%)',
}

type BoxSession = {
  pointerId: number
  start: ScreenPoint
  startClient: ScreenPoint
  currentEnd: ScreenPoint
  moved: boolean
  releasePending: boolean
  mode: BoxSelectionMode
  canvasRect: DOMRect
  candidates: BoxSelectionCandidate[]
  candidateByUID: Map<string, BoxSelectionCandidate>
  selectableUIDs: Set<string>
}

function createScreenProjector(camera: Camera) {
  const point = new Vector3()
  return (world: { x: number; y: number; z: number }): ScreenPoint => {
    point.set(world.x, world.y, world.z).project(camera)
    return {
      x: (point.x + 1) * 0.5,
      y: (1 - point.y) * 0.5,
    }
  }
}

export function getSelectionCandidates(
  camera: Camera,
  scene: Scene,
  canvasRect: DOMRect,
): BoxSelectionCandidate[] {
  const state = useBoundStore.getState()
  const selectableBoardPieces = state.boardPieces
  const visibleUIDs = new Set(
    getVisibleSelectionPieces(
      selectableBoardPieces,
      state.boardHexes,
      state.viewingLevel,
      state.isShowStartZones,
      state.isShowGlyphs,
    )
      .filter(
        (piece) =>
          piecesSoFar[piece.inventoryID]?.terrain !== HexTerrain.startZone,
      )
      .map((piece) => piece.uid),
  )
  for (const piece of selectableBoardPieces) {
    if (
      isVoidMatPieceID(piece.inventoryID) &&
      piece.altitude <= state.viewingLevel
    ) {
      visibleUIDs.add(piece.uid)
    }
  }
  const selectable = selectableBoardPieces.filter(
    (piece) =>
      visibleUIDs.has(piece.uid) &&
      piecesSoFar[piece.inventoryID]?.terrain !== HexTerrain.startZone,
  )
  const exposedTableVoidHexesByUID = new Map<
    string,
    ReturnType<typeof getVoidMatHexes>
  >()
  if (state.cameraMode === 'birdsEye' && state.viewingLevel === 1) {
    for (const piece of selectable) {
      if (!isVoidMatPieceID(piece.inventoryID) || piece.altitude !== 0) {
        continue
      }
      const exposedHexes = getVoidMatHexes(piece).filter(
        (hex) =>
          findVoidMatAtTableHex(selectableBoardPieces, state.boardHexes, hex)
            ?.uid === piece.uid,
      )
      if (exposedHexes.length) {
        exposedTableVoidHexesByUID.set(piece.uid, exposedHexes)
      }
    }
  }
  const birdsEyeLevels =
    state.cameraMode === 'birdsEye'
      ? getBirdsEyeDisplayedLevels({
          boardPieces: state.boardPieces,
          boardHexes: state.boardHexes,
        })
      : undefined
  const selectableUIDs = new Set(
    selectable
      .filter((piece) => {
        if (!birdsEyeLevels) return true
        const level = birdsEyeLevels.get(piece.uid)
        return (
          level !== undefined &&
          (classifyBirdsEyeLevel(level, state.viewingLevel, false) ===
            'current' ||
            exposedTableVoidHexesByUID.has(piece.uid))
        )
      })
      .map((piece) => piece.uid),
  )
  if (!selectableUIDs.size) return []

  const normalizedProject = createScreenProjector(camera)
  const projectWorld = (world: { x: number; y: number; z: number }) => {
    const point = normalizedProject(world)
    return {
      x: point.x * canvasRect.width,
      y: point.y * canvasRect.height,
    }
  }
  const hexCentersByUID = new Map<string, ScreenPoint[]>()
  for (const hex of Object.values(state.boardHexes)) {
    const uid = hex.boardPieceUID
    if (!uid || !selectableUIDs.has(uid) || hex.isVerticalClearanceHex) {
      continue
    }
    const center = projectWorld(getBoardHex3DCoords(hex))
    const centers = hexCentersByUID.get(uid)
    if (centers) centers.push(center)
    else hexCentersByUID.set(uid, [center])
  }
  for (const [uid, hexes] of exposedTableVoidHexesByUID) {
    const centers = hexCentersByUID.get(uid) ?? []
    centers.push(
      ...hexes.map((hex) =>
        projectWorld(getBoardHex3DCoords({ ...hex, altitude: 0 })),
      ),
    )
    hexCentersByUID.set(uid, centers)
  }

  const missingHexUIDs = new Set(
    selectable
      .filter((piece) => !hexCentersByUID.get(piece.uid)?.length)
      .map((piece) => piece.uid),
  )
  const renderedCenterByUID = new Map<string, ScreenPoint>()
  const bounds = new Box3()
  const center = new Vector3()
  scene.traverse((object) => {
    const uid = object.userData.boardPieceUID
    if (typeof uid !== 'string' || !missingHexUIDs.has(uid)) return
    bounds.setFromObject(object)
    if (bounds.isEmpty()) return
    bounds.getCenter(center)
    renderedCenterByUID.set(
      uid,
      projectWorld({ x: center.x, y: center.y, z: center.z }),
    )
    missingHexUIDs.delete(uid)
  })

  return selectable
    .filter((piece) => selectableUIDs.has(piece.uid))
    .map((piece) => ({
      uid: piece.uid,
      hexCenters: hexCentersByUID.get(piece.uid) ?? [],
      fallbackCenter:
        renderedCenterByUID.get(piece.uid) ??
        projectWorld(
          getBoardHex3DCoords({
            ...piece.pieceCoords,
            altitude:
              piece.altitude + (isVoidMatPieceID(piece.inventoryID) ? 0 : 1),
          }),
        ),
      visible: true,
    }))
}

export function expandSeatedGroups(selectedUIDs: readonly string[]) {
  const state = useBoundStore.getState()
  return addBoxSelectionGroups(selectedUIDs, selectedUIDs, (uid) =>
    getSeatedGroupUIDs(
      uid,
      state.boardHexes,
      state.boardPieces,
      state.hexMap.setsUsed,
    ),
  )
}

/** Every piece under the box, hidden ones included. */
export function getPiecesThroughBox(
  scene: Scene,
  camera: Camera,
  canvasRect: DOMRect,
  candidates: readonly BoxSelectionCandidate[],
  first: ScreenPoint,
  second: ScreenPoint,
) {
  const trianglesByUID = getProjectedPieceTriangles(
    scene,
    camera,
    canvasRect,
    new Set(candidates.map(({ uid }) => uid)),
    normalizeScreenRectangle(first, second),
  )
  return getPieceUIDsInRectangle(
    candidates.map((candidate) => ({
      ...candidate,
      screenTriangles: trianglesByUID.get(candidate.uid) ?? [],
    })),
    first,
    second,
    'xray',
  )
}

/** What a box that takes pieces out of the selection can hit. */
export function keepSelected(candidates: BoxSelectionCandidate[]) {
  const selected = new Set(useBoundStore.getState().selectedPieceIDs)
  return candidates.filter(({ uid }) => selected.has(uid))
}

/** Takes pieces and their seated groups out of the selection. */
export function deselectPieces(uids: readonly string[]) {
  const state = useBoundStore.getState()
  const next = removeBoxSelectionGroups(state.selectedPieceIDs, uids, (uid) =>
    getSeatedGroupUIDs(
      uid,
      state.boardHexes,
      state.boardPieces,
      state.hexMap.setsUsed,
    ),
  )
  if (next.length !== state.selectedPieceIDs.length)
    state.setSelectedPieceIDs(next)
}

/** A dot on each piece the box would take, red where it takes them out. */
export function syncPreviewMarkers(
  previewRoot: HTMLElement,
  previewMarkers: Map<string, HTMLSpanElement>,
  selectedUIDs: readonly string[],
  rectangle: ScreenRectangle,
  candidateByUID: ReadonlyMap<string, BoxSelectionCandidate>,
  camera: Camera,
  canvasRect: DOMRect,
  isDeselect = false,
) {
  const inside = new Set(selectedUIDs)
  const projectWorld = createScreenProjector(camera)
  for (const uid of inside) {
    if (previewMarkers.has(uid)) continue
    const candidate = candidateByUID.get(uid)
    const piece = candidate
      ? undefined
      : useBoundStore
          .getState()
          .boardPieces.find((boardPiece) => boardPiece.uid === uid)
    if (!candidate && !piece) continue
    const center =
      candidate?.hexCenters.find(
        (point) =>
          point.x >= rectangle.left &&
          point.x <= rectangle.right &&
          point.y >= rectangle.top &&
          point.y <= rectangle.bottom,
      ) ??
      candidate?.fallbackCenter ??
      (() => {
        if (!piece) return undefined
        const point = projectWorld(
          getBoardHex3DCoords({
            ...piece.pieceCoords,
            altitude: piece.altitude + 1,
          }),
        )
        return {
          x: point.x * canvasRect.width,
          y: point.y * canvasRect.height,
        }
      })()
    if (!center) continue
    const marker = document.createElement('span')
    marker.setAttribute('aria-hidden', 'true')
    marker.dataset.previewPieceUid = uid
    Object.assign(marker.style, previewStyle, isDeselect && deselectBoxStyle, {
      left: `${center.x}px`,
      top: `${center.y}px`,
    })
    previewMarkers.set(uid, marker)
    previewRoot.appendChild(marker)
  }
  for (const [uid, marker] of previewMarkers) {
    if (!inside.has(uid)) {
      marker.remove()
      previewMarkers.delete(uid)
    }
  }
}

export function BoxSelectionController({
  enabled = true,
}: {
  enabled?: boolean
}) {
  const { camera, gl, scene } = useThree()

  useEffect(() => {
    const canvas = gl.domElement
    const renderResources = createBoxSelectionRenderResources()
    const overlay = document.createElement('div')
    overlay.setAttribute('aria-hidden', 'true')
    overlay.dataset.testid = 'box-selection-overlay'
    overlay.dataset.state = 'idle'
    Object.assign(overlay.style, overlayStyle)
    const box = document.createElement('div')
    box.dataset.boxSelectionRectangle = ''
    Object.assign(box.style, boxStyle, { display: 'none' })
    const previewRoot = document.createElement('div')
    previewRoot.dataset.boxSelectionPreviews = ''
    Object.assign(previewRoot.style, { position: 'absolute', inset: '0' })
    overlay.append(box, previewRoot)
    document.body.appendChild(overlay)

    const raycaster = new Raycaster()
    const pointer = new Vector2()
    const previewMarkers = new Map<string, HTMLSpanElement>()
    let session: BoxSession | null = null
    let previewFrameId = 0

    const getCandidates = (mode: BoxSelectionMode, rect: DOMRect) => {
      const candidates = getSelectionCandidates(camera, scene, rect)
      return mode === 'deselect' ? keepSelected(candidates) : candidates
    }

    const clearPreview = () => {
      if (previewFrameId) cancelAnimationFrame(previewFrameId)
      previewFrameId = 0
      previewMarkers.clear()
      previewRoot.replaceChildren()
    }

    const hideOverlay = () => {
      overlay.style.display = 'none'
      box.style.display = 'none'
      overlay.dataset.state = 'idle'
      clearPreview()
    }

    const cancel = (releaseCapture = true) => {
      const active = session
      session = null
      hideOverlay()
      if (
        releaseCapture &&
        active &&
        canvas.hasPointerCapture(active.pointerId)
      ) {
        canvas.releasePointerCapture(active.pointerId)
      }
    }

    const localPoint = (event: PointerEvent, active: BoxSession) => ({
      x: Math.max(
        0,
        Math.min(
          active.canvasRect.width,
          event.clientX - active.canvasRect.left,
        ),
      ),
      y: Math.max(
        0,
        Math.min(
          active.canvasRect.height,
          event.clientY - active.canvasRect.top,
        ),
      ),
    })

    const refreshCanvasRect = (active: BoxSession) => {
      const previous = active.canvasRect
      const current = canvas.getBoundingClientRect()
      const sizeChanged =
        current.width !== previous.width || current.height !== previous.height
      if (
        current.left !== previous.left ||
        current.top !== previous.top ||
        sizeChanged
      ) {
        active.canvasRect = current
        active.start = {
          x: Math.max(
            0,
            Math.min(current.width, active.startClient.x - current.left),
          ),
          y: Math.max(
            0,
            Math.min(current.height, active.startClient.y - current.top),
          ),
        }
        overlay.style.left = `${current.left}px`
        overlay.style.top = `${current.top}px`
        overlay.style.width = `${current.width}px`
        overlay.style.height = `${current.height}px`
        if (sizeChanged) {
          active.candidates = getCandidates(active.mode, current)
          active.candidateByUID = new Map(
            active.candidates.map((candidate) => [candidate.uid, candidate]),
          )
          active.selectableUIDs = new Set(
            active.candidates.map((candidate) => candidate.uid),
          )
        }
      }
    }

    const getSelectedUIDs = (active: BoxSession, end: ScreenPoint) =>
      active.mode === 'shift'
        ? [
            ...renderVisiblePieceUIDsInRectangle(
              gl,
              scene,
              camera,
              active.canvasRect,
              normalizeScreenRectangle(active.start, end),
              active.selectableUIDs,
              renderResources,
            ),
          ]
        : getPiecesThroughBox(
            scene,
            camera,
            active.canvasRect,
            active.candidates,
            active.start,
            end,
          )

    const commitSelection = (
      active: BoxSession,
      selectedUIDs: readonly string[],
    ) => {
      if (active.mode === 'deselect') {
        deselectPieces(selectedUIDs)
        if (session === active) cancel(false)
        return
      }
      const state = useBoundStore.getState()
      const nextSelection = addBoxSelectionGroups(
        state.selectedPieceIDs,
        selectedUIDs,
        (uid) =>
          getSeatedGroupUIDs(
            uid,
            state.boardHexes,
            state.boardPieces,
            state.hexMap.setsUsed,
          ),
      )
      if (nextSelection.length !== state.selectedPieceIDs.length) {
        state.setSelectedPieceIDs(nextSelection)
      }
      if (session === active) cancel(false)
    }

    const schedulePreview = (active: BoxSession) => {
      if (previewFrameId) return
      previewFrameId = requestAnimationFrame(() => {
        previewFrameId = 0
        if (session !== active || !active.moved) return
        const selectedUIDs = getSelectedUIDs(active, active.currentEnd)
        syncPreviewMarkers(
          previewRoot,
          previewMarkers,
          expandSeatedGroups(selectedUIDs),
          normalizeScreenRectangle(active.start, active.currentEnd),
          active.candidateByUID,
          camera,
          active.canvasRect,
          active.mode === 'deselect',
        )
        if (active.releasePending) commitSelection(active, selectedUIDs)
      })
    }

    const updateBox = (event: PointerEvent, active: BoxSession) => {
      const end = localPoint(event, active)
      active.currentEnd = end
      if (
        !active.moved &&
        Math.hypot(
          event.clientX - active.startClient.x,
          event.clientY - active.startClient.y,
        ) > CLICK_DRAG_TOLERANCE_PX
      ) {
        active.moved = true
        overlay.style.display = 'block'
        box.style.display = 'block'
        overlay.dataset.state = 'selecting'
        overlay.dataset.mode = active.mode
        Object.assign(
          box.style,
          boxStyle,
          active.mode === 'xray' && xrayBoxStyle,
          active.mode === 'deselect' && deselectBoxStyle,
        )
      }
      if (!active.moved) return

      const rectangle = normalizeScreenRectangle(active.start, end)
      box.style.left = `${rectangle.left}px`
      box.style.top = `${rectangle.top}px`
      box.style.width = `${rectangle.right - rectangle.left}px`
      box.style.height = `${rectangle.bottom - rectangle.top}px`

      schedulePreview(active)
    }

    const findPieceAt = (
      event: PointerEvent,
      visibleUIDs: ReadonlySet<string>,
    ) => {
      const bounds = canvas.getBoundingClientRect()
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      )
      camera.updateMatrixWorld()
      scene.updateMatrixWorld(true)
      raycaster.params.Line.threshold = 0.02
      raycaster.setFromCamera(pointer, camera)
      const state = useBoundStore.getState()
      const rawIntersections = raycaster.intersectObject(scene, true)
      const intersections =
        state.cameraMode === 'birdsEye'
          ? filterBirdsEyeIntersections(
              rawIntersections,
              event.pointerType === 'touch',
            )
          : rawIntersections
      let uid: string | undefined
      let hitPoint: Vector3 | undefined
      for (const intersection of intersections) {
        hitPoint ??= intersection.point
        let object: (typeof intersection)['object'] | null = intersection.object
        while (object) {
          const directInstanceUID = object.userData.boxSelectionPieceUID
          if (typeof directInstanceUID === 'string') {
            uid = directInstanceUID
            break
          }
          const instanceUIDs = object.userData.boxSelectionInstanceUIDs
          const instanceUID =
            typeof intersection.instanceId === 'number' &&
            Array.isArray(instanceUIDs)
              ? instanceUIDs[intersection.instanceId]
              : undefined
          if (typeof instanceUID === 'string') {
            uid = instanceUID
            break
          }
          const candidateUID = object.userData.boardPieceUID
          if (typeof candidateUID === 'string') {
            uid = candidateUID
            break
          }
          object = object.parent
        }
        uid ??= getBirdsEyeIntersectionPieceUID(intersection)
        if (uid) break
      }
      if (
        !uid &&
        hitPoint &&
        [hitPoint.x, hitPoint.y, hitPoint.z].every(Number.isFinite)
      ) {
        const pointerHex = worldToCube(hitPoint.x, hitPoint.z)
        uid = Object.values(state.boardHexes)
          .filter(
            (hex) =>
              hex.q === pointerHex.q &&
              hex.r === pointerHex.r &&
              hex.boardPieceUID &&
              visibleUIDs.has(hex.boardPieceUID),
          )
          .sort(
            (first, second) =>
              Math.abs(getBoardHex3DCoords(first).y - hitPoint.y) -
              Math.abs(getBoardHex3DCoords(second).y - hitPoint.y),
          )[0]?.boardPieceUID
      }
      if (uid && !visibleUIDs.has(uid)) uid = undefined
      return { uid, hitPoint }
    }

    const consume = (event: PointerEvent) => {
      event.preventDefault()
      event.stopImmediatePropagation()
    }

    const onPointerDown = (event: PointerEvent) => {
      if (session) {
        consume(event)
        cancel()
        return
      }
      if (
        event.button !== 0 ||
        event.pointerType === 'touch' ||
        !getBoxSelectionMode(event.shiftKey, event.ctrlKey, event.metaKey) ||
        !enabled ||
        useBoundStore.getState().isTakingPicture
      ) {
        return
      }
      consume(event)
      const canvasRect = canvas.getBoundingClientRect()
      camera.updateMatrixWorld()
      scene.updateMatrixWorld(true)
      const start = {
        x: Math.max(
          0,
          Math.min(canvasRect.width, event.clientX - canvasRect.left),
        ),
        y: Math.max(
          0,
          Math.min(canvasRect.height, event.clientY - canvasRect.top),
        ),
      }
      const mode = getBoxSelectionMode(
        event.shiftKey,
        event.ctrlKey,
        event.metaKey,
      )
      if (!mode) return
      const candidates = getCandidates(mode, canvasRect)
      session = {
        pointerId: event.pointerId,
        start,
        startClient: { x: event.clientX, y: event.clientY },
        currentEnd: start,
        moved: false,
        releasePending: false,
        mode,
        canvasRect,
        candidates,
        candidateByUID: new Map(
          candidates.map((candidate) => [candidate.uid, candidate]),
        ),
        selectableUIDs: new Set(candidates.map((candidate) => candidate.uid)),
      }
      overlay.dataset.state = 'pressed'
      overlay.dataset.mode = mode
      overlay.style.left = `${canvasRect.left}px`
      overlay.style.top = `${canvasRect.top}px`
      overlay.style.width = `${canvasRect.width}px`
      overlay.style.height = `${canvasRect.height}px`
      canvas.setPointerCapture(event.pointerId)
      const state = useBoundStore.getState()
      state.toggleHoveredPieceID('')
      state.toggleHoveredHex(undefined)
      state.toggleHoveredWorldPoint(undefined)
    }

    const onPointerMove = (event: PointerEvent) => {
      const active = session
      if (!active || active.pointerId !== event.pointerId) return
      consume(event)
      if (hasAdditionalNonTouchButtons(event.pointerType, event.buttons)) {
        cancel()
        return
      }
      refreshCanvasRect(active)
      updateBox(event, active)
    }

    const onPointerUp = (event: PointerEvent) => {
      const active = session
      if (!active || active.pointerId !== event.pointerId) return
      consume(event)
      refreshCanvasRect(active)
      if (active.moved) {
        const end = localPoint(event, active)
        active.currentEnd = end
        active.releasePending = true
        const rectangle = normalizeScreenRectangle(active.start, end)
        box.style.left = `${rectangle.left}px`
        box.style.top = `${rectangle.top}px`
        box.style.width = `${rectangle.right - rectangle.left}px`
        box.style.height = `${rectangle.bottom - rectangle.top}px`
        schedulePreview(active)
        return
      } else if (useBoundStore.getState().penMode !== PICK_PEN_MODE) {
        const { uid, hitPoint } = findPieceAt(
          event,
          // A click without a box still adds or removes any one piece.
          new Set(
            getSelectionCandidates(camera, scene, active.canvasRect).map(
              (candidate) => candidate.uid,
            ),
          ),
        )
        if (uid) {
          useBoundStore
            .getState()
            .toggleSelectedPieceID(
              uid,
              true,
              hitPoint && [hitPoint.x, hitPoint.z].every(Number.isFinite)
                ? { x: hitPoint.x, z: hitPoint.z }
                : undefined,
            )
        }
      }
      cancel()
    }

    const onPointerCancel = (event: PointerEvent) => {
      if (!session || session.pointerId !== event.pointerId) return
      consume(event)
      cancel()
    }

    const onLostPointerCapture = (event: PointerEvent) => {
      if (session?.pointerId === event.pointerId && !session.releasePending) {
        cancel(false)
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (!session || event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      cancel()
    }

    const onBlur = () => cancel()

    canvas.addEventListener('pointerdown', onPointerDown, true)
    canvas.addEventListener('pointermove', onPointerMove, true)
    canvas.addEventListener('pointerup', onPointerUp, true)
    canvas.addEventListener('pointercancel', onPointerCancel, true)
    canvas.addEventListener('lostpointercapture', onLostPointerCapture, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('blur', onBlur)
    return () => {
      cancel()
      canvas.removeEventListener('pointerdown', onPointerDown, true)
      canvas.removeEventListener('pointermove', onPointerMove, true)
      canvas.removeEventListener('pointerup', onPointerUp, true)
      canvas.removeEventListener('pointercancel', onPointerCancel, true)
      canvas.removeEventListener(
        'lostpointercapture',
        onLostPointerCapture,
        true,
      )
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('blur', onBlur)
      disposeBoxSelectionRenderResources(renderResources)
      overlay.remove()
    }
  }, [camera, enabled, gl, scene])

  return null
}
