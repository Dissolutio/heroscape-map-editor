import { describe, expect, it } from 'vitest'
import {
  getPieceWheelAction,
  shouldRotatePlacementWithWheel,
} from '../data/dragRotation'
import { piecesSoFar } from '../data/pieces'
import { Pieces } from '../types'

const getPiece = (id: string) => {
  const piece = piecesSoFar[id]
  if (!piece) throw new Error(`Missing piece fixture ${id}`)
  return piece
}

const route = (overrides: Partial<Parameters<typeof getPieceWheelAction>[0]>) =>
  getPieceWheelAction({
    isEnabled: true,
    isMovePiecesEnabled: true,
    ctrlOrMeta: false,
    isDragging: false,
    isPlacing: false,
    isValidPlacement: false,
    isRotatablePlacement: false,
    isSelectMode: true,
    selectedPieceCount: 0,
    hasSelectedObjectiveMarker: false,
    ...overrides,
  })

describe('piece wheel rotation routing', () => {
  it('keeps the existing zoom and drag behavior when disabled', () => {
    expect(route({ isEnabled: false })).toBe('zoom')
    expect(route({ isEnabled: false, isDragging: true })).toBe('drag')
  })

  it('uses Ctrl or Cmd for zoom before placement and selection', () => {
    expect(
      route({
        ctrlOrMeta: true,
        isPlacing: true,
        isValidPlacement: true,
        isRotatablePlacement: true,
        selectedPieceCount: 1,
      }),
    ).toBe('zoom')
  })

  it('routes drag before placement and selection', () => {
    expect(
      route({
        isDragging: true,
        isPlacing: true,
        isValidPlacement: true,
        isRotatablePlacement: true,
        selectedPieceCount: 1,
      }),
    ).toBe('drag')
  })

  it('rotates a placeable, wheel-rotatable piece before considering selection', () => {
    expect(
      route({
        isPlacing: true,
        isValidPlacement: true,
        isRotatablePlacement: true,
        selectedPieceCount: 1,
      }),
    ).toBe('place')
  })

  it('allows wheel rotation while placing Laur add-ons', () => {
    const addon = getPiece(Pieces.laurWallLong)
    expect(shouldRotatePlacementWithWheel(addon)).toBe(true)
    expect(
      route({
        isPlacing: true,
        isValidPlacement: true,
        isRotatablePlacement: shouldRotatePlacementWithWheel(addon),
      }),
    ).toBe('place')
  })

  it('rotates selection anywhere in select mode', () => {
    expect(route({ selectedPieceCount: 1 })).toBe('selection')
    expect(route({ hasSelectedObjectiveMarker: true })).toBe('selection')
  })

  it('zooms instead of rotating a selection when Move pieces is off', () => {
    expect(route({ isMovePiecesEnabled: false, selectedPieceCount: 1 })).toBe(
      'zoom',
    )
    expect(
      route({ isMovePiecesEnabled: false, hasSelectedObjectiveMarker: true }),
    ).toBe('zoom')
  })

  it('zooms for invalid placements and without a selection', () => {
    expect(
      route({
        isPlacing: true,
        isValidPlacement: false,
        isRotatablePlacement: true,
      }),
    ).toBe('zoom')
    expect(route({ isSelectMode: false })).toBe('zoom')
  })

  it('uses piece data to skip visually symmetric one-hex placements', () => {
    expect(shouldRotatePlacementWithWheel(getPiece(Pieces.grass1))).toBe(false)
    expect(shouldRotatePlacementWithWheel(getPiece(Pieces.battlement))).toBe(
      false,
    )
    expect(shouldRotatePlacementWithWheel(getPiece(Pieces.roadWall))).toBe(true)
    expect(shouldRotatePlacementWithWheel(getPiece(Pieces.grass3))).toBe(true)
    expect(shouldRotatePlacementWithWheel(getPiece(Pieces.tree10))).toBe(true)
  })
})
