import { useSyncExternalStore } from 'react'
import { notifyShadowUpdateRequested } from './shadowInvalidation'

/**
 * Pieces and markers on their way from the dock to the map. The board has them
 * already, but the map doesn't draw them until they land.
 */
let arriving: ReadonlySet<string> = new Set()
const listeners = new Set<() => void>()

function publish(next: ReadonlySet<string>) {
  arriving = next
  for (const listener of listeners) listener()
}

export function hideUntilLanded(uids: readonly string[], duration: number) {
  publish(new Set([...arriving, ...uids]))
  // A timer, not the animation's end, so nothing can stay hidden.
  setTimeout(() => {
    const landed = new Set(uids)
    publish(new Set([...arriving].filter((uid) => !landed.has(uid))))
    notifyShadowUpdateRequested('piece-landed')
  }, duration)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const getArrivingUIDs = () => arriving

export const useArrivingUIDs = () =>
  useSyncExternalStore(subscribe, getArrivingUIDs, getArrivingUIDs)
