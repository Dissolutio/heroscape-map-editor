import { describe, expect, it } from 'vitest'
import { countDockPieces } from '../controls/buildDock/DockFewPieces'
import { buildPickerGroups } from '../data/buildPickerFamilies'

describe('the short desktop dock', () => {
  it('counts kinds of piece, not map marks, which are always on offer', () => {
    const marks = buildPickerGroups
      .filter((group) => group.family === 'Map marks')
      .flatMap((group) => group.ids)
    expect(marks.length).toBeGreaterThan(12)
    expect(countDockPieces({ ids: new Set(marks) })).toBe(0)
    expect(countDockPieces({ ids: new Set([...marks, 'g1', 'g7']) })).toBe(2)
  })
})
