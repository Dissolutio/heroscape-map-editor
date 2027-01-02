import { CLICK_DRAG_TOLERANCE_PX } from './constants'

type PointerGestureEvent = Pick<
  PointerEvent,
  'button' | 'clientX' | 'clientY' | 'pointerId'
>

type PointerGesture = {
  button: number
  pointerId: number
  startX: number
  startY: number
  moved: boolean
}

type PointerGestureRelease = {
  button: number
  pointerId: number
  moved: boolean
}

export class PointerGestureTracker {
  private gesture: PointerGesture | null = null
  private lastRelease: PointerGestureRelease | null = null
  private isReleaseInProgress = false

  pointerDown(event: PointerGestureEvent) {
    this.gesture = {
      button: event.button,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
    }
    this.lastRelease = null
    this.isReleaseInProgress = false
  }

  pointerMove(event: PointerGestureEvent) {
    if (
      !this.gesture ||
      this.gesture.pointerId !== event.pointerId ||
      this.gesture.moved
    ) {
      return
    }
    this.gesture.moved =
      Math.hypot(
        event.clientX - this.gesture.startX,
        event.clientY - this.gesture.startY,
      ) > CLICK_DRAG_TOLERANCE_PX
  }

  pointerUp(event: PointerGestureEvent, suppressClick = false) {
    const gesture = this.gesture
    if (suppressClick) {
      this.lastRelease = {
        button: event.button,
        pointerId: event.pointerId,
        moved: true,
      }
      if (gesture?.pointerId === event.pointerId) this.gesture = null
      this.isReleaseInProgress = true
      return
    }
    if (
      !gesture ||
      gesture.button !== event.button ||
      gesture.pointerId !== event.pointerId
    ) {
      return
    }
    this.lastRelease = {
      button: gesture.button,
      pointerId: gesture.pointerId,
      moved: gesture.moved,
    }
    this.gesture = null
    this.isReleaseInProgress = true
  }

  pointerCancel(event: PointerGestureEvent) {
    if (this.gesture?.pointerId !== event.pointerId) return
    this.gesture = null
    this.lastRelease = null
    this.isReleaseInProgress = false
  }

  finishRelease(event: PointerGestureEvent) {
    if (
      this.lastRelease?.button === event.button &&
      this.lastRelease.pointerId === event.pointerId
    ) {
      this.isReleaseInProgress = false
    }
  }

  isMovedReleaseInProgress() {
    return this.isReleaseInProgress && this.lastRelease?.moved === true
  }

  didLastReleaseMove(button: number) {
    return (
      this.lastRelease?.button === button && this.lastRelease.moved === true
    )
  }

  reset() {
    this.gesture = null
    this.lastRelease = null
    this.isReleaseInProgress = false
  }
}

const pointerGestureTracker = new PointerGestureTracker()

export function startPointerGestureTracking(
  suppressMultiTouchClicks: () => boolean = () => false,
) {
  let releaseTimer: number | undefined
  const activeTouches = new Set<number>()
  let multiTouch = false
  const clearReleaseTimer = () => {
    if (releaseTimer === undefined) return
    window.clearTimeout(releaseTimer)
    releaseTimer = undefined
  }
  const onPointerDown = (event: PointerEvent) => {
    clearReleaseTimer()
    if (
      event.pointerType === 'touch' &&
      event.target instanceof HTMLCanvasElement &&
      suppressMultiTouchClicks()
    ) {
      activeTouches.add(event.pointerId)
      if (activeTouches.size > 1) multiTouch = true
    }
    pointerGestureTracker.pointerDown(event)
  }
  const onPointerMove = (event: PointerEvent) =>
    pointerGestureTracker.pointerMove(event)
  const onPointerUpCapture = (event: PointerEvent) => {
    const suppressClick = multiTouch && activeTouches.has(event.pointerId)
    pointerGestureTracker.pointerUp(event, suppressClick)
    activeTouches.delete(event.pointerId)
    if (activeTouches.size === 0) multiTouch = false
    clearReleaseTimer()
    releaseTimer = window.setTimeout(() => {
      pointerGestureTracker.finishRelease(event)
      releaseTimer = undefined
    }, 0)
  }
  const onPointerUp = (event: PointerEvent) => {
    pointerGestureTracker.finishRelease(event)
    clearReleaseTimer()
  }
  const onPointerCancel = (event: PointerEvent) => {
    pointerGestureTracker.pointerCancel(event)
    activeTouches.delete(event.pointerId)
    if (activeTouches.size === 0) multiTouch = false
  }

  window.addEventListener('pointerdown', onPointerDown, true)
  window.addEventListener('pointermove', onPointerMove, true)
  window.addEventListener('pointerup', onPointerUpCapture, true)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerCancel, true)

  return () => {
    clearReleaseTimer()
    window.removeEventListener('pointerdown', onPointerDown, true)
    window.removeEventListener('pointermove', onPointerMove, true)
    window.removeEventListener('pointerup', onPointerUpCapture, true)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerCancel, true)
    pointerGestureTracker.reset()
  }
}

export const isPointerReleaseMoved = () =>
  pointerGestureTracker.isMovedReleaseInProgress()

export const didLastPointerGestureMove = (button: number) =>
  pointerGestureTracker.didLastReleaseMove(button)
