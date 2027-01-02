import { CameraControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import CameraControlsImpl from 'camera-controls'
import type React from 'react'
import { useEffect, useRef } from 'react'
import { enqueueSnackbar } from 'notistack'
import { Vector3 } from 'three'
import useBoundStore from '../../store/store'
import { installCtrlWheelZoom } from './ctrlWheelZoom'
import { installLinuxTrackpadZoom } from './linuxTrackpadZoom'
import { useHotkeys } from 'react-hotkeys-hook'
import { useHotkeyConfig } from '../../controls/useHotkeyConfig'
import type { HotkeyAction } from '../../data/hotkeys'
import { applyCameraPose, BIRDS_EYE_UP, birdsEyePosition } from './birdsEyePose'
import {
  getAutomaticCameraFov,
  getCameraMaxDistance,
  scaleCameraDistanceForFov,
} from '../../data/cameraLens'

let hasShownCameraLockHint = false
let cameraLockWiggleTimer: number | null = null

function signalCameraLockedGesture() {
  const root = document.documentElement
  root.dataset.cameraLockWiggle = 'true'
  if (cameraLockWiggleTimer !== null) {
    window.clearTimeout(cameraLockWiggleTimer)
  }
  cameraLockWiggleTimer = window.setTimeout(() => {
    delete root.dataset.cameraLockWiggle
    cameraLockWiggleTimer = null
  }, 450)
  if (hasShownCameraLockHint) return
  hasShownCameraLockHint = true
  enqueueSnackbar({
    message: 'The camera is locked. Tap the lock to move it.',
    variant: 'info',
    autoHideDuration: 4000,
    preventDuplicate: true,
  })
}

export default function MyCameraControls({
  cameraControlsRef,
  onCameraMove,
  isSelectionMenuOpen,
}: {
  cameraControlsRef: React.RefObject<CameraControls>
  onCameraMove: () => void
  isSelectionMenuOpen: boolean
}) {
  const isOrthoCam = useBoundStore((s) => s.isOrthoCam)
  const isBirdsEye = useBoundStore((s) => s.cameraMode === 'birdsEye')
  const cameraFov = useBoundStore((s) => s.cameraFov)
  const isAutomaticCameraFov = useBoundStore((s) => s.isAutomaticCameraFov)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const invalidate = useThree((s) => s.invalidate)
  const domElement = useThree((s) => s.gl.domElement)
  const poses = useRef<
    Partial<
      Record<
        'free' | 'birdsEye',
        { position: Vector3; target: Vector3; zoom: number; fov: number }
      >
    >
  >({})
  const appliedMode = useRef<'free' | 'birdsEye' | null>(null)

  const isTouchBoxing = useBoundStore(
    (s) => s.touchBox !== null && !s.isTakingPicture,
  )
  const fov = isAutomaticCameraFov
    ? getAutomaticCameraFov(size.width, size.height)
    : cameraFov
  const currentFov = useRef(fov)
  currentFov.current = fov

  useEffect(() => {
    const controls = cameraControlsRef.current
    if (!controls) return
    const originalTwoTouchAction = controls.touches.two
    const ownerDocument = domElement.ownerDocument
    const points = new Map<number, { x: number; y: number }>()
    const lockGestureOrigins = new Map<number, { x: number; y: number }>()
    let pinch:
      | { fingerDistance: number; cameraDistance: number; zoom: number }
      | undefined
    const getFingerDistance = (
      touchPoints: Map<number, { x: number; y: number }>,
    ) => {
      const [first, second] = touchPoints.values()
      return Math.hypot(first.x - second.x, first.y - second.y)
    }
    const startPinch = () => {
      if (points.size !== 2) {
        pinch = undefined
        return
      }
      const position = controls.getPosition(new Vector3())
      const target = controls.getTarget(new Vector3())
      pinch = {
        fingerDistance: getFingerDistance(points),
        cameraDistance: position.distanceTo(target),
        zoom: controls.camera.zoom,
      }
    }
    const pointerDown = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return
      // A completed drag consumes pointerup at window capture, before this
      // pinch tracker sees it. A primary touch starts a fresh contact set.
      if (event.isPrimary) {
        points.clear()
        lockGestureOrigins.clear()
        pinch = undefined
      }
      points.set(event.pointerId, { x: event.clientX, y: event.clientY })
      lockGestureOrigins.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY,
      })
      if (points.size >= 2) {
        const store = useBoundStore.getState()
        if (
          store.isCameraDisabled &&
          !store.isTakingPicture &&
          !store.isDraggingPiece &&
          !store.objectiveMarkerDragPreview
        ) {
          signalCameraLockedGesture()
        }
        controls.touches.two = CameraControlsImpl.ACTION.TOUCH_TRUCK
        startPinch()
      }
    }
    const pointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return
      const previous = points.get(event.pointerId)
      if (!previous) return
      const store = useBoundStore.getState()
      if (store.isCameraDisabled && !store.isTakingPicture) {
        const origin = lockGestureOrigins.get(event.pointerId)
        if (
          !store.isDraggingPiece &&
          !store.objectiveMarkerDragPreview &&
          !store.touchBox &&
          !store.isPickingSymmetryCenter &&
          origin &&
          Math.hypot(event.clientX - origin.x, event.clientY - origin.y) >= 8
        ) {
          signalCameraLockedGesture()
        }
        points.set(event.pointerId, { x: event.clientX, y: event.clientY })
        return
      }
      if (points.size === 2 && pinch) {
        const nextPoints = new Map(points)
        nextPoints.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY,
        })
        const nextDistance = getFingerDistance(nextPoints)
        if (pinch.fingerDistance > 0 && nextDistance > 0) {
          const ratio = nextDistance / pinch.fingerDistance
          if ('isOrthographicCamera' in controls.camera) {
            pinch.zoom = Math.max(
              controls.minZoom,
              Math.min(controls.maxZoom, pinch.zoom * ratio),
            )
            controls.zoomTo(pinch.zoom)
          } else {
            pinch.cameraDistance = Math.max(
              controls.minDistance,
              Math.min(controls.maxDistance, pinch.cameraDistance / ratio),
            )
            controls.dollyTo(pinch.cameraDistance)
          }
        }
        pinch.fingerDistance = nextDistance
      }
      points.set(event.pointerId, { x: event.clientX, y: event.clientY })
    }
    const pointerEnd = (event: PointerEvent) => {
      if (event.pointerType !== 'touch') return
      points.delete(event.pointerId)
      lockGestureOrigins.delete(event.pointerId)
      if (points.size === 2) startPinch()
      else if (points.size < 2) pinch = undefined
    }
    controls.touches.two = CameraControlsImpl.ACTION.TOUCH_TRUCK
    const removeCtrlWheelZoom = installCtrlWheelZoom(domElement)
    const removeLinuxTrackpadZoom = installLinuxTrackpadZoom(domElement)
    domElement.addEventListener('pointerdown', pointerDown, true)
    ownerDocument.addEventListener('pointermove', pointerMove, true)
    ownerDocument.addEventListener('pointerup', pointerEnd, true)
    ownerDocument.addEventListener('pointercancel', pointerEnd, true)
    return () => {
      removeCtrlWheelZoom()
      removeLinuxTrackpadZoom()
      domElement.removeEventListener('pointerdown', pointerDown, true)
      ownerDocument.removeEventListener('pointermove', pointerMove, true)
      ownerDocument.removeEventListener('pointerup', pointerEnd, true)
      ownerDocument.removeEventListener('pointercancel', pointerEnd, true)
      controls.touches.two = originalTwoTouchAction
    }
  }, [camera, cameraControlsRef, domElement])

  useEffect(
    () =>
      useBoundStore.subscribe((state, previous) => {
        if (state.cameraMode === previous.cameraMode) return
        const controls = cameraControlsRef.current
        if (!controls) return
        poses.current[previous.cameraMode] = {
          position: controls.getPosition(new Vector3()),
          target: controls.getTarget(new Vector3()),
          zoom: controls.camera.zoom,
          fov: currentFov.current,
        }
        if (previous.cameraMode === 'birdsEye') {
          controls.camera.up.set(0, 1, 0)
          controls.updateCameraUp()
        }
      }),
    [cameraControlsRef],
  )

  useEffect(() => {
    const controls = cameraControlsRef.current
    const wantsOrtho = isBirdsEye || isOrthoCam
    if (!controls || wantsOrtho !== 'isOrthographicCamera' in camera) return
    const mode = isBirdsEye ? 'birdsEye' : 'free'
    // One finger draws the selection box, so only two move the camera then.
    controls.mouseButtons.left = isTouchBoxing
      ? CameraControlsImpl.ACTION.NONE
      : isBirdsEye
        ? CameraControlsImpl.ACTION.TRUCK
        : CameraControlsImpl.ACTION.ROTATE
    controls.touches.one = isTouchBoxing
      ? CameraControlsImpl.ACTION.NONE
      : isBirdsEye
        ? CameraControlsImpl.ACTION.TOUCH_TRUCK
        : CameraControlsImpl.ACTION.TOUCH_ROTATE
    if (appliedMode.current === mode) return
    appliedMode.current = mode
    const target = controls.getTarget(new Vector3())
    const position = controls.getPosition(new Vector3())
    if (isBirdsEye) camera.up.set(...BIRDS_EYE_UP)
    else camera.up.set(0, 1, 0)
    controls.updateCameraUp()
    controls.minZoom = isBirdsEye ? 0.1 : 0
    controls.maxZoom = isBirdsEye ? 200 : Number.POSITIVE_INFINITY
    const pose = poses.current[mode]
    if (pose) {
      const position = pose.position.clone()
      const target = pose.target.clone()
      const distance = position.distanceTo(target)
      if (mode === 'free' && !isOrthoCam && distance > 0) {
        const nextDistance = scaleCameraDistanceForFov(distance, pose.fov, fov)
        position
          .sub(target)
          .multiplyScalar(nextDistance / distance)
          .add(target)
      }
      applyCameraPose(
        controls,
        position,
        target,
        'isOrthographicCamera' in camera ? pose.zoom : undefined,
      )
    } else if (isBirdsEye) {
      applyCameraPose(controls, birdsEyePosition(target), target)
    } else {
      applyCameraPose(controls, position, target)
    }
    invalidate()
  }, [
    camera,
    cameraControlsRef,
    invalidate,
    isBirdsEye,
    fov,
    isOrthoCam,
    isTouchBoxing,
  ])
  // A piece drag also locks it (see world/drag/dragController.ts, which
  // locks it imperatively first: this prop alone comes too late)
  const isCameraDisabled = useBoundStore(
    (s) => (s.isCameraDisabled && !s.isTakingPicture) || s.isDraggingPiece,
  )
  const { hotkeyConfig } = useHotkeyConfig()
  const cameraHotkeyOptions = {
    enabled: !isSelectionMenuOpen,
  }
  const cameraActions: Partial<Record<HotkeyAction, () => void>> = {
    cameraPanUp: () => cameraControlsRef?.current?.truck(0, -1, true),
    cameraPanDown: () => cameraControlsRef?.current?.truck(0, 1, true),
    cameraPanLeft: () => cameraControlsRef?.current?.truck(-1, 0, true),
    cameraPanRight: () => cameraControlsRef?.current?.truck(1, 0, true),
    cameraRotateUp: () =>
      !isBirdsEye && cameraControlsRef.current?.rotate(0, -Math.PI / 180, true),
    cameraRotateDown: () =>
      !isBirdsEye && cameraControlsRef.current?.rotate(0, Math.PI / 180, true),
    cameraRotateLeft: () =>
      !isBirdsEye && cameraControlsRef.current?.rotate(-Math.PI / 180, 0, true),
    cameraRotateRight: () =>
      !isBirdsEye && cameraControlsRef.current?.rotate(Math.PI / 180, 0, true),
    cameraRotateLeftFar: () =>
      !isBirdsEye &&
      cameraControlsRef.current?.rotate((15 * -Math.PI) / 180, 0, true),
    cameraRotateRightFar: () =>
      !isBirdsEye &&
      cameraControlsRef.current?.rotate((15 * Math.PI) / 180, 0, true),
    cameraZoomIn: () =>
      isOrthoCam || isBirdsEye
        ? cameraControlsRef?.current?.zoom(1, true)
        : cameraControlsRef?.current?.dolly(1, true),
    cameraZoomOut: () =>
      isOrthoCam || isBirdsEye
        ? cameraControlsRef?.current?.zoom(-1, true)
        : cameraControlsRef?.current?.dolly(-1, true),
  }
  const cameraHotkeys = Object.keys(hotkeyConfig).filter((key) => {
    const action = hotkeyConfig[key]
    return action !== undefined && cameraActions[action] !== undefined
  })
  useHotkeys(
    cameraHotkeys,
    (_, hotkeysEvent) => {
      const action = hotkeyConfig[hotkeysEvent.hotkey]
      if (action) cameraActions[action]?.()
    },
    cameraHotkeyOptions,
    [hotkeyConfig, isOrthoCam, isBirdsEye],
  )

  return (
    <CameraControls
      ref={cameraControlsRef}
      makeDefault
      enabled={!isCameraDisabled}
      onChange={onCameraMove}
      maxPolarAngle={Math.PI / 2} // this keeps the camera on a half-sphere around the map, rather than allowing camera to go under the map
      minDistance={1} // this keeps the camera above ground and out of the board hexes nether region
      maxDistance={getCameraMaxDistance(fov)}
      smoothTime={0.3}
      dollySpeed={1}
      // mouseButtons={{
      //   left: isCameraDisabled ? 0 : 1, // No action
      //   middle: 0, // No action
      //   right: isCameraDisabled ? 0 : 2, // No action
      //   wheel: isCameraDisabled ? 0 : 8, // Zoom (hard to configure between ortho and perspective, no luck)
      // }}
    />
  )
}
