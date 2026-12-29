import { afterEach, describe, expect, it, vi } from 'vitest'
import { flyToDock, MAX_FLIGHTS } from '../controls/flyToDock'

vi.mock('../world/drag/dragController', () => ({
  // Hexes with q below 0 are out of view.
  getScreenPoint: ({ q }: { q: number }) => ({ x: q, y: 1, visible: q >= 0 }),
}))

const at = (q: number) => ({ id: 'g1', hex: { q, r: 0, s: -q, altitude: 0 } })

afterEach(() => vi.unstubAllGlobals())

describe('flyToDock', () => {
  const flights = (hexes: number[]) => {
    const dispatchEvent = vi.fn()
    vi.stubGlobal('window', { dispatchEvent })
    flyToDock(hexes.map(at))
    return dispatchEvent.mock.calls.map(([event]) => event.detail.x)
  }

  it('starts each piece where it is, and leaves out those out of view', () => {
    expect(flights([3, -1, 5])).toEqual([3, 5])
  })

  it('stops at the most flights at once', () => {
    expect(flights(Array.from({ length: 40 }, (_, q) => q))).toHaveLength(
      MAX_FLIGHTS,
    )
  })
})
