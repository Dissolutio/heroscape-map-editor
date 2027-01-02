import { expect, it } from 'vitest'
import { getWebKitGtkZoomDelta } from '../world/camera/linuxTrackpadZoom'

it('zooms 3 times as far on a trackpad, and like other browsers on a mouse', () => {
  // One notch of a wheel, whatever the height of the window
  expect(getWebKitGtkZoomDelta({ deltaY: -86, wheelDelta: 120 })).toBe(-120)
  expect(getWebKitGtkZoomDelta({ deltaY: 172, wheelDelta: -240 })).toBe(240)
  // Parts of a notch, down to ones too small for wheelDelta
  expect(getWebKitGtkZoomDelta({ deltaY: -8, wheelDelta: 11 })).toBe(-24)
  expect(getWebKitGtkZoomDelta({ deltaY: 0.2, wheelDelta: 0 })).toBeCloseTo(0.6)
})
