import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import useBoundStore from '../store/store'
import { CLICK_DRAG_TOLERANCE_PX } from '../utils/constants'
import {
  normalizeScreenRectangle,
  type ScreenPoint,
  type ScreenRectangle,
} from './boxSelection'
import {
  boxStyle,
  deselectBoxStyle,
  expandSeatedGroups,
  getPiecesThroughBox,
  getSelectionCandidates,
  keepSelected,
  overlayStyle,
  syncPreviewMarkers,
} from './BoxSelectionController'
import {
  createBoxSelectionRenderResources,
  disposeBoxSelectionRenderResources,
  renderVisiblePieceUIDsInRectangle,
} from './boxSelectionRendering'
import {
  fitBox,
  getBoxCorner,
  hitBox,
  moveBox,
  resizeBox,
  type BoxCorner,
  type BoxHit,
} from './touchBox'

const HANDLE_DOT = 18
/** How long the camera has to be still before the pieces are counted again. */
const SETTLE_MS = 150

type Gesture = {
  pointerId: number
  hit: BoxHit
  start: ScreenPoint
  from: ScreenRectangle | null
  moved: boolean
}

/**
 * The box drawn with a finger to select pieces: draw it, then move it or drag
 * its corners. Two fingers still move the camera; the box stays on screen.
 */
export function TouchBoxSelection() {
  const { get, gl, scene } = useThree()
  const onFrame = useRef<(() => void) | null>(null)
  useFrame(() => onFrame.current?.())

  useEffect(() => {
    const canvas = gl.domElement
    const resources = createBoxSelectionRenderResources()
    const overlay = document.createElement('div')
    overlay.setAttribute('aria-hidden', 'true')
    overlay.dataset.testid = 'touch-box-overlay'
    Object.assign(overlay.style, overlayStyle, { display: 'block' })
    const boxElement = document.createElement('div')
    boxElement.dataset.boxSelectionRectangle = ''
    Object.assign(boxElement.style, boxStyle, { display: 'none' })
    const previewRoot = document.createElement('div')
    Object.assign(previewRoot.style, { position: 'absolute', inset: '0' })
    const handles = (['nw', 'ne', 'sw', 'se'] as BoxCorner[]).map((corner) => {
      const element = document.createElement('div')
      element.dataset.boxHandle = corner
      Object.assign(element.style, {
        position: 'absolute',
        display: 'none',
        width: `${HANDLE_DOT}px`,
        height: `${HANDLE_DOT}px`,
        borderRadius: '50%',
        border: '3px solid var(--primary)',
        background: 'var(--card)',
        boxSizing: 'border-box',
        transform: 'translate(-50%, -50%)',
      })
      return { corner, element }
    })
    overlay.append(
      boxElement,
      previewRoot,
      ...handles.map(({ element }) => element),
    )
    document.body.appendChild(overlay)

    const markers = new Map<string, HTMLSpanElement>()
    const fingers = new Set<number>()
    let box: ScreenRectangle | null = null
    let gesture: Gesture | null = null
    let frameId = 0
    let settleTimer = 0
    let view = ''

    const draw = () => {
      const rect = canvas.getBoundingClientRect()
      Object.assign(overlay.style, {
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
      })
      boxElement.style.display = box ? 'block' : 'none'
      if (box) {
        Object.assign(boxElement.style, {
          left: `${box.left}px`,
          top: `${box.top}px`,
          width: `${box.right - box.left}px`,
          height: `${box.bottom - box.top}px`,
        })
      }
      const inset = HANDLE_DOT / 2
      for (const { corner, element } of handles) {
        element.style.display = box ? 'block' : 'none'
        if (!box) continue
        const at = getBoxCorner(box, corner)
        // Whole, also in a corner of the map.
        const x = Math.max(inset, Math.min(rect.width - inset, at.x))
        const y = Math.max(inset, Math.min(rect.height - inset, at.y))
        element.style.left = `${x}px`
        element.style.top = `${y}px`
      }
    }

    const isDeselecting = () => !!useBoundStore.getState().touchBox?.isDeselect
    const setUIDs = (uids: readonly string[] | null) =>
      useBoundStore
        .getState()
        .setTouchBox({ uids, isDeselect: isDeselecting() })

    const paintBox = () => {
      const color = isDeselecting() ? 'var(--destructive)' : 'var(--primary)'
      Object.assign(boxElement.style, {
        borderColor: color,
        background: isDeselecting()
          ? deselectBoxStyle.background
          : boxStyle.background,
      })
      for (const { element } of handles) element.style.borderColor = color
    }

    const clearMarkers = () => {
      markers.clear()
      previewRoot.replaceChildren()
    }

    const findPieces = () => {
      if (!box) return
      const camera = get().camera
      camera.updateMatrixWorld()
      scene.updateMatrixWorld(true)
      const rect = canvas.getBoundingClientRect()
      const isDeselect = isDeselecting()
      const all = getSelectionCandidates(camera, scene, rect)
      const candidates = isDeselect ? keepSelected(all) : all
      const hit = isDeselect
        ? getPiecesThroughBox(
            scene,
            camera,
            rect,
            candidates,
            { x: box.left, y: box.top },
            { x: box.right, y: box.bottom },
          )
        : renderVisiblePieceUIDsInRectangle(
            gl,
            scene,
            camera,
            rect,
            box,
            new Set(candidates.map((candidate) => candidate.uid)),
            resources,
          )
      const selected = new Set(useBoundStore.getState().selectedPieceIDs)
      const uids = expandSeatedGroups([...hit]).filter(
        (uid) => !isDeselect || selected.has(uid),
      )
      syncPreviewMarkers(
        previewRoot,
        markers,
        uids,
        box,
        new Map(candidates.map((candidate) => [candidate.uid, candidate])),
        camera,
        rect,
        isDeselect,
      )
      if (useBoundStore.getState().touchBox) setUIDs(uids)
    }

    const schedule = () => {
      if (frameId) return
      frameId = requestAnimationFrame(() => {
        frameId = 0
        findPieces()
      })
    }

    const refreshLater = () => {
      clearMarkers()
      window.clearTimeout(settleTimer)
      settleTimer = window.setTimeout(findPieces, SETTLE_MS)
    }

    onFrame.current = () => {
      const { camera, size } = get()
      const next = [
        ...camera.matrixWorld.elements,
        ...camera.projectionMatrix.elements,
        size.width,
        size.height,
      ].join()
      if (next === view) return
      const isFirst = view === ''
      view = next
      if (isFirst || !box) return draw()
      box = fitBox(box, canvas.getBoundingClientRect())
      draw()
      refreshLater()
    }

    const localPoint = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      return {
        x: Math.max(0, Math.min(rect.width, event.clientX - rect.left)),
        y: Math.max(0, Math.min(rect.height, event.clientY - rect.top)),
      }
    }

    const onPointerDown = (event: PointerEvent) => {
      if (event.isPrimary) fingers.clear()
      fingers.add(event.pointerId)
      if (fingers.size > 1) {
        // A second finger means the camera: undo what the first one began.
        if (gesture?.moved) {
          box = gesture.from
          draw()
          if (box) schedule()
          else {
            clearMarkers()
            setUIDs(null)
          }
        }
        gesture = null
        return
      }
      if (event.button !== 0) return
      const start = localPoint(event)
      gesture = {
        pointerId: event.pointerId,
        hit: box
          ? hitBox(box, start, canvas.getBoundingClientRect())
          : 'outside',
        start,
        from: box,
        moved: false,
      }
    }

    const onPointerMove = (event: PointerEvent) => {
      if (!gesture || gesture.pointerId !== event.pointerId) return
      const point = localPoint(event)
      const dx = point.x - gesture.start.x
      const dy = point.y - gesture.start.y
      gesture.moved ||= Math.hypot(dx, dy) > CLICK_DRAG_TOLERANCE_PX
      if (!gesture.moved) return
      const bounds = canvas.getBoundingClientRect()
      const { from, hit } = gesture
      if (!from || hit === 'outside') {
        box = normalizeScreenRectangle(gesture.start, point)
      } else if (hit === 'move') {
        box = moveBox(from, dx, dy, bounds)
      } else {
        box = resizeBox(from, hit, dx, dy, bounds)
      }
      draw()
      schedule()
    }

    const onPointerEnd = (event: PointerEvent) => {
      fingers.delete(event.pointerId)
      if (!gesture || gesture.pointerId !== event.pointerId) return
      if (gesture.moved && box) {
        box = fitBox(box, canvas.getBoundingClientRect())
        draw()
        schedule()
      }
      gesture = null
    }

    // Undo, the viewing level and the like change what the box takes.
    const unsubscribe = useBoundStore.subscribe((state, previous) => {
      if (
        state.touchBox &&
        !!state.touchBox.isDeselect !== !!previous.touchBox?.isDeselect
      ) {
        paintBox()
        clearMarkers()
        if (box) schedule()
      }
      if (
        box &&
        (state.boardPieces !== previous.boardPieces ||
          state.viewingLevel !== previous.viewingLevel ||
          state.isShowGlyphs !== previous.isShowGlyphs)
      ) {
        refreshLater()
      }
    })

    draw()
    canvas.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove, true)
    window.addEventListener('pointerup', onPointerEnd, true)
    window.addEventListener('pointercancel', onPointerEnd, true)
    return () => {
      onFrame.current = null
      unsubscribe()
      cancelAnimationFrame(frameId)
      window.clearTimeout(settleTimer)
      canvas.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove, true)
      window.removeEventListener('pointerup', onPointerEnd, true)
      window.removeEventListener('pointercancel', onPointerEnd, true)
      disposeBoxSelectionRenderResources(resources)
      overlay.remove()
    }
  }, [get, gl, scene])

  return null
}
