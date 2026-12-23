import { type TouchEvent, useRef } from 'react'

/** Let the sheet scroll normally. A downward pull from its top dismisses it. */
export function usePickerSwipe(close: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null)
  return {
    onTouchStart(event: TouchEvent<HTMLElement>) {
      const touch = event.touches[0]
      start.current =
        event.touches.length === 1 && event.currentTarget.scrollTop <= 0
          ? { x: touch.clientX, y: touch.clientY }
          : null
    },
    onTouchEnd(event: TouchEvent<HTMLElement>) {
      const point = start.current
      const touch = event.changedTouches[0]
      start.current = null
      if (!point || event.touches.length || !touch) return
      const dy = touch.clientY - point.y
      if (dy >= 44 && dy > Math.abs(touch.clientX - point.x)) close()
    },
    onTouchCancel() {
      start.current = null
    },
  }
}
