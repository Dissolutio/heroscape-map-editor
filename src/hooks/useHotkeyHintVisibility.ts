import { useSyncExternalStore } from 'react'

// Not hover: some Android phones say they can hover.
const COARSE_POINTER_QUERY = '(pointer: coarse)'
const subscribers = new Set<() => void>()
let keyboardUsed = false
let pointerQuery: MediaQueryList | null = null

function notifySubscribers() {
  for (const subscriber of subscribers) subscriber()
}

/** A phone's on-screen keyboard sends keys too, but only to a text field. */
function handleKeyDown(event: KeyboardEvent) {
  if (keyboardUsed) return
  const { target } = event
  if (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input, textarea'))
  )
    return
  keyboardUsed = true
  window.removeEventListener('keydown', handleKeyDown, true)
  notifySubscribers()
}

function getSnapshot() {
  if (typeof window === 'undefined') return true
  return keyboardUsed || !window.matchMedia(COARSE_POINTER_QUERY).matches
}

function subscribe(subscriber: () => void) {
  if (typeof window === 'undefined') return () => undefined

  subscribers.add(subscriber)
  if (subscribers.size === 1) {
    pointerQuery = window.matchMedia(COARSE_POINTER_QUERY)
    pointerQuery.addEventListener('change', notifySubscribers)
    if (!keyboardUsed) {
      window.addEventListener('keydown', handleKeyDown, true)
    }
  }

  return () => {
    subscribers.delete(subscriber)
    if (subscribers.size === 0 && pointerQuery) {
      pointerQuery.removeEventListener('change', notifySubscribers)
      pointerQuery = null
      if (!keyboardUsed) {
        window.removeEventListener('keydown', handleKeyDown, true)
      }
    }
  }
}

export function useHotkeyHintVisibility() {
  return useSyncExternalStore(subscribe, getSnapshot, () => true)
}
