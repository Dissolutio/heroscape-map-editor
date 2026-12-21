import { useSyncExternalStore } from 'react'

const COARSE_POINTER_QUERY = '(pointer: coarse) and (hover: none)'
const subscribers = new Set<() => void>()
let keyboardUsed = false
let pointerQuery: MediaQueryList | null = null

function notifySubscribers() {
  for (const subscriber of subscribers) subscriber()
}

function handleKeyDown() {
  if (keyboardUsed) return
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
