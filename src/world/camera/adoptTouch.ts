import type { CameraControls } from '@react-three/drei'

type TrackedPointer = {
  pointerId: number
  clientX: number
  clientY: number
  deltaX: number
  deltaY: number
  mouseButton: null
}

/**
 * Tells the camera about a finger that is already down. The camera is off while
 * a finger presses a piece, so it misses that finger; without it, a second
 * finger would not make a two-finger pan. Call it with the camera on, before the
 * second finger's pointerdown reaches the camera.
 */
export function adoptTouch(
  controls: CameraControls,
  finger: { pointerId: number; x: number; y: number },
) {
  // camera-controls has no public way to add a pointer (checked with 2.10.1)
  const pointers = (
    controls as unknown as { _activePointers?: TrackedPointer[] }
  )._activePointers
  const isTracked = () =>
    pointers?.some(({ pointerId }) => pointerId === finger.pointerId)
  if (!pointers || !controls.enabled || isTracked()) return
  pointers.push({
    pointerId: finger.pointerId,
    clientX: finger.x,
    clientY: finger.y,
    deltaX: 0,
    deltaY: 0,
    mouseButton: null,
  })

  // The canceled press swallows this finger's release, so pass it on.
  const onRelease = (event: PointerEvent) => {
    if (event.pointerId !== finger.pointerId) return
    window.removeEventListener('pointerup', onRelease, true)
    window.removeEventListener('pointercancel', onRelease, true)
    setTimeout(() => {
      if (!isTracked()) return
      document.dispatchEvent(
        new PointerEvent('pointerup', {
          pointerId: finger.pointerId,
          pointerType: 'touch',
          clientX: event.clientX,
          clientY: event.clientY,
        }),
      )
    }, 0)
  }
  window.addEventListener('pointerup', onRelease, true)
  window.addEventListener('pointercancel', onRelease, true)
}
