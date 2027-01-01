import type { FocusEvent, PointerEvent } from 'react'

/**
 * Shows what a button would do while a mouse is over it or the keyboard is on
 * it. Not for a finger: a tapped button keeps the focus, and would go on showing
 * the next step after the one just made.
 */
export const previewHandlers = (show: () => void, clear: () => void) => ({
  onPointerEnter: (event: PointerEvent) => {
    if (event.pointerType !== 'touch') show()
  },
  onPointerLeave: clear,
  onFocus: (event: FocusEvent) => {
    if (event.currentTarget.matches(':focus-visible')) show()
  },
  onBlur: clear,
})
