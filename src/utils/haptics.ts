export type HapticEvent =
  | 'longPress'
  | 'cameraActions'
  | 'cameraResistance'
  | 'mapBorder'
  | 'piecePlaced'
  | 'placementRefused'
  | 'tooltip'

const patterns: Record<HapticEvent, VibratePattern> = {
  longPress: 35,
  cameraActions: 35,
  cameraResistance: 16,
  mapBorder: 12,
  piecePlaced: 10,
  placementRefused: [24, 35, 24],
  tooltip: 10,
}

export function triggerHaptic(event: HapticEvent, enabled: boolean) {
  if (!enabled || typeof navigator === 'undefined') return false
  if (typeof navigator.vibrate !== 'function') return false
  return navigator.vibrate(patterns[event])
}
