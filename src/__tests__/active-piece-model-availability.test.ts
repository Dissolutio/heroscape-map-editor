import { describe, expect, it } from 'vitest'
import { shouldUseTexturedPieceModel } from '../data/pieceIcons'
import { Pieces } from '../types'

describe('Active Piece model availability', () => {
  it('uses textured models above Low for pictured pieces and land', () => {
    expect(shouldUseTexturedPieceModel(Pieces.tree10, 'low')).toBe(false)
    expect(shouldUseTexturedPieceModel(Pieces.tree10, 'medium')).toBe(true)
    expect(shouldUseTexturedPieceModel(Pieces.tree10, 'high')).toBe(true)
    expect(shouldUseTexturedPieceModel(Pieces.grass1, 'low')).toBe(false)
    expect(shouldUseTexturedPieceModel(Pieces.grass1, 'medium')).toBe(true)
    expect(shouldUseTexturedPieceModel(Pieces.water3, 'high')).toBe(true)
    for (const id of [
      Pieces.generic1,
      Pieces.genericFluid1,
      Pieces.glyphPower,
    ]) {
      expect(shouldUseTexturedPieceModel(id, 'high')).toBe(false)
    }
  })
})
