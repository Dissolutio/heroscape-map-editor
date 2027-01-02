import { it, expect } from 'vitest'
import { doubleTap, flickDown, visitHex } from '../data/buildGestures'
const a = { x: 10, y: 10, t: 10, id: 'a' }
it('pairs nearby taps on the same target only', () => {
  expect(doubleTap(a, { ...a, t: 300 })).toBe(true)
  for (const patch of [{ t: 400 }, { x: 40 }, { id: 'b' }])
    expect(doubleTap(a, { ...a, ...patch })).toBe(false)
})
it('requires recent fast downward travel', () => {
  const end = { x: 15, y: 120, t: 80 }
  expect(flickDown(a, end)).toBe(true)
  for (const patch of [{ x: 130 }, { t: 130 }, { y: -100 }, { y: 25 }])
    expect(flickDown(a, { ...end, ...patch })).toBe(false)
})
it('ignores revisits until the next stroke', () => {
  const seen = new Set<string>()
  seen.add(visitHex(seen, -1, 3)!)
  expect(visitHex(seen, -1, 3)).toBeNull()
  expect(visitHex(seen, 3, -1)).toBe('3,-1')
  expect(visitHex(new Set(), -1, 3)).toBe('-1,3')
})
