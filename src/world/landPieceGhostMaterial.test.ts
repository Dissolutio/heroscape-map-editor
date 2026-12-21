import { describe, expect, it } from 'vitest'
import { PIECE_PREVIEW_OPACITY } from '../utils/constants'
import { getLandPieceGhostMaterialConfig } from './landPieceGhostMaterial'

describe('land-piece ghost material', () => {
  it('uses the same unlit translucent material policy independent of lights', () => {
    const config = getLandPieceGhostMaterialConfig('#526b48')

    expect(config).toEqual({
      materialType: 'basic',
      color: '#526b48',
      transparent: true,
      opacity: PIECE_PREVIEW_OPACITY,
    })
  })
})
