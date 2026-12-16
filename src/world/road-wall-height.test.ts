import { describe, expect, it } from 'vitest'
import { HEXGRID_HEXCAP_FLUID_HEIGHT } from '../utils/constants'
import { getRoadWallHeightOffset } from './roadWallHeight'

describe('road wall height offset', () => {
  it('keeps a wall at its saved level when it is not seated on fluid', () => {
    expect(getRoadWallHeightOffset(false)).toBe(0)
  })

  it('drops a fluid-seated wall by half a level', () => {
    expect(getRoadWallHeightOffset(true)).toBe(-HEXGRID_HEXCAP_FLUID_HEIGHT)
  })
})
