import type { CameraControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import type React from 'react'
import { useEffect } from 'react'
import {
  isHoldingCamera,
  registerDragContext,
  restoreCamera,
} from './dragController'
import {
  isPressingObjectiveMarker,
  registerObjectiveMarkerDragContext,
} from './objectiveMarkerDragController'

/**
 * A safety net: nothing may leave the camera off. If nothing holds it, the next
 * press anywhere or turn of the wheel puts it back to the user's own lock.
 */
function giveCameraBack() {
  if (!isHoldingCamera() && !isPressingObjectiveMarker()) restoreCamera()
}

/** Hands the drag controller the camera controls and R3F state. */
export function DragContext({
  cameraControlsRef,
}: {
  cameraControlsRef: React.RefObject<CameraControls>
}) {
  const get = useThree((s) => s.get)
  useEffect(() => {
    // Before the drag's own listeners, which may take the camera on this press
    window.addEventListener('pointerdown', giveCameraBack, true)
    window.addEventListener('wheel', giveCameraBack, {
      capture: true,
      passive: true,
    })
    const unregisterPieceDrag = registerDragContext(cameraControlsRef, get)
    const unregisterMarkerDrag = registerObjectiveMarkerDragContext(
      cameraControlsRef,
      get,
    )
    return () => {
      window.removeEventListener('pointerdown', giveCameraBack, true)
      window.removeEventListener('wheel', giveCameraBack, true)
      unregisterPieceDrag()
      unregisterMarkerDrag()
    }
  }, [cameraControlsRef, get])
  return null
}
