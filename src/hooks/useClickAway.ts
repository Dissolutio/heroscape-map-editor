import { type RefObject, useEffect, useRef } from 'react'

/**
 * Call `onClickAway` when a click or touch ends outside the element (the
 * replacement for MUI's ClickAwayListener). Clicks inside portals rendered by
 * the element's children (dialogs, menus) count as outside.
 */
export function useClickAway(
  ref: RefObject<HTMLElement | null>,
  onClickAway: (event: MouseEvent | TouchEvent) => void,
) {
  const handlerRef = useRef(onClickAway)
  handlerRef.current = onClickAway
  useEffect(() => {
    const handle = (event: MouseEvent | TouchEvent) => {
      const element = ref.current
      if (!element || !(event.target instanceof Node)) return
      if (!element.contains(event.target)) handlerRef.current(event)
    }
    document.addEventListener('click', handle)
    document.addEventListener('touchend', handle)
    return () => {
      document.removeEventListener('click', handle)
      document.removeEventListener('touchend', handle)
    }
  }, [ref])
}
