import { afterEach, describe, expect, it, vi } from 'vitest'
import { triggerHaptic } from '../utils/haptics'

describe('haptics', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('does not vibrate when the setting is off', () => {
    const vibrate = vi.fn()
    vi.stubGlobal('navigator', { vibrate })
    expect(triggerHaptic('piecePlaced', false)).toBe(false)
    expect(vibrate).not.toHaveBeenCalled()
  })

  it('does nothing when vibration is not supported', () => {
    vi.stubGlobal('navigator', {})
    expect(triggerHaptic('mapBorder', true)).toBe(false)
  })

  it('uses named event patterns when enabled', () => {
    const vibrate = vi.fn()
    vi.stubGlobal('navigator', { vibrate })
    triggerHaptic('piecePlaced', true)
    triggerHaptic('cameraResistance', true)
    triggerHaptic('placementRefused', true)
    expect(vibrate.mock.calls).toEqual([[10], [16], [[24, 35, 24]]])
  })
})
