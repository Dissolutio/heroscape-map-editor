import { describe, expect, it } from 'vitest'
import { type ScreenRect, placeLabel } from '../data/labelPlacement'

const views = [
  { width: 1280, height: 470 },
  { width: 390, height: 600 },
]
// The longest placement message wraps to two lines at the widest label.
const label = { width: 260, height: 42 }
const hexAt = (x: number, y: number): ScreenRect => ({
  left: x - 22,
  right: x + 22,
  top: y - 25,
  bottom: y + 25,
})
const overlaps = (
  spot: { left: number; top: number },
  rect: ScreenRect,
): boolean =>
  spot.left < rect.right &&
  spot.left + label.width > rect.left &&
  spot.top < rect.bottom &&
  spot.top + label.height > rect.top

describe('placement message position', () => {
  it('stays in the view and off the hex, at every edge and corner', () => {
    for (const view of views) {
      for (const x of [0, 30, view.width / 2, view.width - 30, view.width]) {
        for (const y of [0, 30, view.height / 2, view.height - 30]) {
          const hex = hexAt(x, y)
          const spot = placeLabel({
            footprint: hex,
            pointed: hex,
            label,
            view,
          })

          expect(spot.left).toBeGreaterThanOrEqual(0)
          expect(spot.top).toBeGreaterThanOrEqual(0)
          expect(spot.left + label.width).toBeLessThanOrEqual(view.width)
          expect(spot.top + label.height).toBeLessThanOrEqual(view.height)
          expect(overlaps(spot, hex)).toBe(false)
        }
      }
    }
  })

  it('keeps the pointed hex clear when the piece fills the view', () => {
    const view = views[1]
    const pointed = hexAt(195, 300)
    const spot = placeLabel({
      footprint: { left: 0, top: 0, right: view.width, bottom: view.height },
      pointed,
      label,
      view,
    })

    expect(overlaps(spot, pointed)).toBe(false)
  })
})
