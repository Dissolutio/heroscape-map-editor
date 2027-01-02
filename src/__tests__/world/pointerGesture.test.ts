import { describe, expect, it } from 'vitest'
import { PointerGestureTracker } from '../../utils/pointerGesture'

const pointerEvent = (
  button: number,
  clientX: number,
  clientY: number,
  pointerId = 1,
) => ({ button, clientX, clientY, pointerId })

describe('PointerGestureTracker', () => {
  it('treats a release without movement as a click', () => {
    const tracker = new PointerGestureTracker()
    const press = pointerEvent(0, 10, 20)
    tracker.pointerDown(press)
    tracker.pointerUp(press)

    expect(tracker.didLastReleaseMove(0)).toBe(false)
  })

  it('keeps movement at or under the threshold within click tolerance', () => {
    const tracker = new PointerGestureTracker()
    const press = pointerEvent(0, 10, 20)
    tracker.pointerDown(press)
    tracker.pointerMove(pointerEvent(0, 13, 24))
    tracker.pointerUp(pointerEvent(0, 13, 24))

    expect(tracker.didLastReleaseMove(0)).toBe(false)
  })

  it('marks movement beyond the threshold as a drag', () => {
    const tracker = new PointerGestureTracker()
    const press = pointerEvent(0, 10, 20)
    tracker.pointerDown(press)
    tracker.pointerMove(pointerEvent(0, 14, 24))
    tracker.pointerUp(pointerEvent(0, 14, 24))

    expect(tracker.didLastReleaseMove(0)).toBe(true)
  })

  it('resets the previous gesture on a new press', () => {
    const tracker = new PointerGestureTracker()
    tracker.pointerDown(pointerEvent(0, 10, 20))
    tracker.pointerMove(pointerEvent(0, 20, 20))
    tracker.pointerUp(pointerEvent(0, 20, 20))

    const nextPress = pointerEvent(0, 50, 60)
    tracker.pointerDown(nextPress)
    tracker.pointerUp(nextPress)

    expect(tracker.didLastReleaseMove(0)).toBe(false)
  })

  it('tracks other buttons and reports movement for the released button', () => {
    const tracker = new PointerGestureTracker()
    tracker.pointerDown(pointerEvent(2, 10, 20))
    tracker.pointerMove(pointerEvent(-1, 20, 20))
    tracker.pointerUp(pointerEvent(2, 20, 20))

    expect(tracker.didLastReleaseMove(2)).toBe(true)
    expect(tracker.didLastReleaseMove(0)).toBe(false)
  })

  it('suppresses each release in a multi-touch gesture, including a stationary finger', () => {
    const tracker = new PointerGestureTracker()
    const first = pointerEvent(0, 10, 20, 1)
    const second = pointerEvent(0, 30, 20, 2)
    tracker.pointerDown(first)
    tracker.pointerDown(second)
    tracker.pointerUp(first, true)
    expect(tracker.isMovedReleaseInProgress()).toBe(true)
    tracker.finishRelease(first)
    tracker.pointerUp(second, true)
    expect(tracker.isMovedReleaseInProgress()).toBe(true)
    expect(tracker.didLastReleaseMove(0)).toBe(true)
  })
})
