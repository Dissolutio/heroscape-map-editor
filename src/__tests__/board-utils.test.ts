import { describe, expect, it } from 'vitest'
import type { BoardHex } from '../types'
import { HexTerrain } from '../types'
import { isSettledOnFluid } from '../utils/board-utils'

const hex = (terrain: HexTerrain): BoardHex => ({
  id: '1~0~0',
  q: 0,
  r: 0,
  s: 0,
  altitude: 1,
  pieceID: '',
  inventoryID: '',
  pieceRotation: 0,
  terrain,
})

describe('isSettledOnFluid', () => {
  it('accepts a footprint made entirely of fluid', () => {
    expect(
      isSettledOnFluid([hex(HexTerrain.water), hex(HexTerrain.lava)]),
    ).toBe(true)
  })

  it('accepts fluid with missing footprint hexes', () => {
    expect(isSettledOnFluid([hex(HexTerrain.water), undefined])).toBe(true)
  })

  it('rejects fluid with a solid footprint hex', () => {
    expect(
      isSettledOnFluid([hex(HexTerrain.water), hex(HexTerrain.grass)]),
    ).toBe(false)
  })

  it('rejects a footprint with no hexes', () => {
    expect(isSettledOnFluid([undefined, undefined])).toBe(false)
  })

  it('rejects an empty position with a solid footprint hex', () => {
    expect(isSettledOnFluid([undefined, hex(HexTerrain.grass)])).toBe(false)
  })
})
