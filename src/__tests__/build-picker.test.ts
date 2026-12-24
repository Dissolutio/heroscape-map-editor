import { describe, expect, it } from 'vitest'
import {
  addRecentPiece,
  isPickerModeAvailable,
  matchesPieceSearch,
} from '../controls/piecePickerOptions'
import {
  buildPickerGroups,
  pickerFamilyNames,
} from '../data/buildPickerFamilies'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkerConstants'
import { piecesSoFar } from '../data/pieces'
import { PiecePrefixes, Pieces } from '../types'

describe('build picker', () => {
  it('assigns every registered piece to exactly one family', () => {
    const assigned = buildPickerGroups
      .flatMap(({ ids }) => ids)
      .filter((id) => id !== OBJECTIVE_MARKER_PEN_MODE)
    expect(assigned.sort()).toEqual(Object.keys(piecesSoFar).sort())
  })

  it('keeps terrain and map-mark drill-down categories in picker data', () => {
    const fullHeight = buildPickerGroups.filter(
      ({ family }) => family === 'Full-height terrain',
    )
    const halfHeight = buildPickerGroups.filter(
      ({ family }) => family === 'Half-height terrain',
    )
    const mapMarks = buildPickerGroups
      .filter(({ family }) => family === 'Map marks')
      .map(({ heading }) => heading)

    expect(pickerFamilyNames).toContain('Full-height terrain')
    expect(pickerFamilyNames).toContain('Half-height terrain')
    expect(fullHeight[fullHeight.length - 1]?.heading).toBe('Generic')
    expect(halfHeight[halfHeight.length - 1]?.heading).toBe('Generic Fluid')
    expect(mapMarks).toEqual([
      'Start zones',
      'Power glyphs',
      'Treasure glyphs',
      'Objective markers',
      'Marvel glyphs',
      'C3V glyphs',
      'C3V Playtest',
      'Custom glyphs',
    ])
  })

  it('keeps four different pieces ordered from most recently used', () => {
    const recent = ['ice', 'grass', 'road', 'water']
    expect(addRecentPiece(recent, 'road')).toEqual([
      'road',
      'ice',
      'grass',
      'water',
    ])
    expect(addRecentPiece(recent, 'snow')).toEqual([
      'snow',
      'ice',
      'grass',
      'road',
    ])
  })

  it('searches full names regardless of case or surrounding whitespace', () => {
    expect(matchesPieceSearch(PiecePrefixes.lava, ' molten LAVA ')).toBe(true)
    expect(matchesPieceSearch(PiecePrefixes.lava, 'lava field')).toBe(false)
  })

  it('filters unavailable terrain and VC pieces under separate limits', () => {
    const filter = {
      inventory: { [Pieces.ruins2]: 1, [Pieces.voidMat]: 1 },
      land: new Set<string>([PiecePrefixes.grass]),
      current: '',
      constrained: true,
      includeVC: false,
    }
    expect(isPickerModeAvailable(PiecePrefixes.sand, filter)).toBe(false)
    expect(isPickerModeAvailable(PiecePrefixes.grass, filter)).toBe(true)
    expect(isPickerModeAvailable(Pieces.ruins2, filter)).toBe(true)
    expect(isPickerModeAvailable(Pieces.ruins3, filter)).toBe(false)
    expect(isPickerModeAvailable(Pieces.voidMat, filter)).toBe(false)
    expect(
      isPickerModeAvailable(Pieces.voidMat, { ...filter, includeVC: true }),
    ).toBe(true)
  })
})
