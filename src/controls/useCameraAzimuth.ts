import type { CameraControls } from '@react-three/drei'
import { useEffect, useState, type RefObject } from 'react'

export function useCameraAzimuth(
  cameraControlsRef: RefObject<CameraControls>,
  birdsEye: boolean,
  active = true,
) {
  const [azimuth, setAzimuth] = useState(
    () => cameraControlsRef.current?.azimuthAngle ?? 0,
  )

  useEffect(() => {
    if (!active) return
    if (birdsEye) {
      setAzimuth(0)
      return
    }
    let frame = 0
    let previous = Number.NaN
    const update = () => {
      const next = cameraControlsRef.current?.azimuthAngle ?? 0
      if (Math.abs(next - previous) > 0.0001) {
        previous = next
        setAzimuth(next)
      }
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [active, birdsEye, cameraControlsRef])

  return birdsEye ? 0 : azimuth
}
