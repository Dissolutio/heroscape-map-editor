import { describe, expect, it } from 'vitest'
import { HexTerrain } from '../../../types'
import { shouldShowHeightRing } from '../../../world/maphex/shouldShowHeightRing'

describe('height ring visibility', () => {
  it('shows lower solid hexes only at the low graphics tier', () => {
    const hex = {
      altitude: 0,
      terrain: HexTerrain.grass,
    }

    expect(shouldShowHeightRing(hex, 1, true, false)).toBe(true)
    expect(shouldShowHeightRing(hex, 1, false, false)).toBe(false)
    expect(shouldShowHeightRing(hex, 0, true, false)).toBe(false)
    expect(shouldShowHeightRing({ ...hex, isCap: true }, 1, true, false)).toBe(
      false,
    )
  })

  it('shows empty hexes at level zero except in a picture or without grid lines', () => {
    const hex = {
      altitude: 0,
      terrain: HexTerrain.empty,
    }

    expect(shouldShowHeightRing(hex, 0, false, false)).toBe(true)
    expect(shouldShowHeightRing(hex, 0, false, true)).toBe(false)
    expect(shouldShowHeightRing(hex, 0, false, false, false, false)).toBe(false)
  })

  it('leaves empty hexes on an infinite map to the infinite grid', () => {
    const hex = {
      altitude: 0,
      terrain: HexTerrain.empty,
    }

    expect(shouldShowHeightRing(hex, 0, false, false, true)).toBe(false)
  })
})
