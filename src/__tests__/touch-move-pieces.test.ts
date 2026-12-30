import { describe, expect, it } from 'vitest'
import { shouldDragPlacedPieces } from '../utils/touchMovePieces'

describe('placed-piece dragging', () => {
  it('uses the hand switch only on touch-first devices', () => {
    expect(shouldDragPlacedPieces(true, true)).toBe(true)
    expect(shouldDragPlacedPieces(false, true)).toBe(false)
    expect(shouldDragPlacedPieces(false, false)).toBe(true)
  })
})
