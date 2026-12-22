import { useCallback, useSyncExternalStore } from 'react'

export const TOUCH_FIRST_MEDIA_QUERY = [
  '(pointer: coarse)',
  '(hover: none)',
  '(max-width: 600px)',
  '(min-width: 601px) and (max-height: 500px)',
].join(', ')

/**
 * True while the CSS media query matches, updating live (for example on
 * rotation or window resize). Returns false where `matchMedia` is missing.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window === 'undefined' || !window.matchMedia) {
        return () => undefined
      }
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    [query],
  )
  const getSnapshot = () =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia(query).matches
      : false
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}
