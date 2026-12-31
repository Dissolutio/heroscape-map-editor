import type { CameraControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import type React from 'react'
import { useEffect, useRef } from 'react'
import { Vector3, type PerspectiveCamera } from 'three'
import {
  getAutomaticCameraFov,
  scaleCameraDistanceForFov,
} from '../../data/cameraLens'
import useBoundStore from '../../store/store'

export default function PerspectiveFovApplier({
  cameraControlsRef,
  perspectiveCameraRef,
}: {
  cameraControlsRef: React.RefObject<CameraControls>
  perspectiveCameraRef: React.RefObject<PerspectiveCamera>
}) {
  const cameraFov = useBoundStore((state) => state.cameraFov)
  const isAutomaticCameraFov = useBoundStore(
    (state) => state.isAutomaticCameraFov,
  )
  const setCurrentCameraFov = useBoundStore(
    (state) => state.setCurrentCameraFov,
  )
  const size = useThree((state) => state.size)
  const fov = isAutomaticCameraFov
    ? getAutomaticCameraFov(size.width, size.height)
    : cameraFov
  const isOrthoCam = useBoundStore((state) => state.isOrthoCam)
  const invalidate = useThree((state) => state.invalidate)
  const previousFov = useRef(fov)

  useEffect(() => {
    const camera = perspectiveCameraRef.current
    if (!camera) return

    const oldFov = previousFov.current
    camera.fov = fov
    camera.updateProjectionMatrix()

    if (
      oldFov !== fov &&
      !isOrthoCam &&
      useBoundStore.getState().cameraMode !== 'birdsEye'
    ) {
      const controls = cameraControlsRef.current
      if (controls) {
        const position = controls.getPosition(new Vector3())
        const target = controls.getTarget(new Vector3())
        const distance = position.distanceTo(target)
        if (distance > 0) {
          const nextDistance = scaleCameraDistanceForFov(distance, oldFov, fov)
          position
            .sub(target)
            .multiplyScalar(nextDistance / distance)
            .add(target)
          controls.setPosition(position.x, position.y, position.z, false)
        }
      }
    }

    previousFov.current = fov
    setCurrentCameraFov(fov)
    invalidate()
  }, [
    cameraControlsRef,
    fov,
    invalidate,
    isOrthoCam,
    perspectiveCameraRef,
    setCurrentCameraFov,
  ])

  return null
}
