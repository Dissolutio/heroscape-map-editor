import type { CameraControls } from '@react-three/drei'
import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import useBoundStore from '../store/store'

/**
 * Turns the HexDirectionPad inside it with the 3D camera, so its buttons point
 * the way the pieces move on screen. Sets a CSS variable instead of state:
 * orbiting would otherwise render the whole panel every frame.
 */
export function FollowCameraTurn({
  cameraControlsRef,
  children,
}: {
  cameraControlsRef?: RefObject<CameraControls>
  children: ReactNode
}) {
  const wrapper = useRef<HTMLDivElement>(null)
  const isBirdsEye = useBoundStore((s) => s.cameraMode === 'birdsEye')

  useEffect(() => {
    let frame = 0
    let last: number | undefined
    const update = () => {
      const angle = isBirdsEye
        ? 0
        : (cameraControlsRef?.current?.azimuthAngle ?? 0)
      if (angle !== last) {
        wrapper.current?.style.setProperty('--camera-turn', `${angle}rad`)
        last = angle
      }
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [isBirdsEye, cameraControlsRef])

  return (
    <div ref={wrapper} className="contents">
      {children}
    </div>
  )
}
