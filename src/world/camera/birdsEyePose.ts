import type { CameraControls } from '@react-three/drei'
import { Vector3 } from 'three'

export const BIRDS_EYE_UP = [0, 0, -1] as const

export function birdsEyePosition(target: Vector3): Vector3 {
  return new Vector3(target.x, target.y + 60, target.z)
}

export function applyCameraPose(
  controls: CameraControls,
  position: Vector3,
  target: Vector3,
  zoom?: number,
) {
  controls.setLookAt(
    position.x,
    position.y,
    position.z,
    target.x,
    target.y,
    target.z,
    false,
  )
  if (zoom !== undefined) controls.zoomTo(zoom, false)
  controls.update(0)
}
