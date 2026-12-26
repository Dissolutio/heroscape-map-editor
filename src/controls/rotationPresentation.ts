import type { BoardHexes, BoardPiece } from '../types'

export type RotationPresentation = {
  source: BoardPiece[]
  target: BoardPiece[]
  boardHexes: BoardHexes
}
const listeners = new Set<(turn: RotationPresentation) => void>()
export function presentRotation(turn: RotationPresentation) {
  for (const listener of listeners) listener(turn)
  return listeners.size > 0
}
export function subscribeToRotationPresentation(
  listener: (turn: RotationPresentation) => void,
) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
const settledListeners = new Set<(success: boolean) => void>()
export function settleRotation(success: boolean) {
  for (const listener of settledListeners) listener(success)
}
export function subscribeToRotationSettled(
  listener: (success: boolean) => void,
) {
  settledListeners.add(listener)
  return () => {
    settledListeners.delete(listener)
  }
}
