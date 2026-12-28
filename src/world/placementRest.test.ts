import { describe, expect, it } from 'vitest'
import type { BoardHex } from '../types'
import { isPlacementResting, type PlacementRest } from './placementRest'

const hex = (altitude: number, q = 0) =>
  ({ id: `${altitude}~${q}~0`, q, r: 0, s: -q, altitude }) as BoardHex
const table = hex(0)
const rest: PlacementRest = {
  hoveredHex: table,
  boardPieces: [],
  penMode: 'g',
  pieceSize: 1,
  penModeRotation: 0,
  viewingLevel: 1,
  cameraMode: 'free',
}

describe('the preview after a piece is placed', () => {
  it('stays away while nothing changed', () => {
    expect(isPlacementResting(rest, { ...rest })).toBe(true)
    expect(isPlacementResting(null, rest)).toBe(false)
  })

  it('comes back in 3D once the hover is on the new piece', () => {
    expect(isPlacementResting(rest, { ...rest, hoveredHex: hex(1) })).toBe(
      false,
    )
  })

  it('stays away in 2D until the pointer is over another hex', () => {
    const flat = { ...rest, cameraMode: 'birdsEye' as const }
    expect(isPlacementResting(flat, { ...flat, hoveredHex: hex(1) })).toBe(true)
    expect(isPlacementResting(flat, { ...flat, hoveredHex: hex(0, 1) })).toBe(
      false,
    )
  })

  it('comes back when the pen, the level or the map changes', () => {
    for (const change of [
      { penMode: 'r' },
      { penModeRotation: 1 },
      { viewingLevel: 2 },
      { boardPieces: [] },
    ])
      expect(isPlacementResting(rest, { ...rest, ...change })).toBe(false)
  })
})
