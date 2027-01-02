import { describe, expect, it } from 'vitest'
import {
  BIRDS_EYE_GHOST_MAX_GROUPS,
  classifyBirdsEyeLevel,
  classifyBirdsEyePiece,
  classifyBirdsEyePieces,
  getBirdsEyeGhostDistanceBucket,
  getBirdsEyeGhostOpacity,
  partitionBirdsEyeGeometry,
} from '../data/birdsEyeVisibility'
import { Pieces } from '../types'
import { makeTable, place } from './helpers/board'

describe("Bird's eye visibility", () => {
  it('classifies whole and half levels without rounding', () => {
    expect(classifyBirdsEyeLevel(1, 1.5, false)).toBe('lower')
    expect(classifyBirdsEyeLevel(1.5, 1.5, false)).toBe('current')
    expect(classifyBirdsEyeLevel(2, 1.5, false)).toBe('hidden')
    expect(classifyBirdsEyeLevel(2, 1.5, true)).toBe('ghost')
  })

  it('counts half a level under a whole viewing level as on it', () => {
    expect(classifyBirdsEyeLevel(1.5, 2, false)).toBe('current')
    expect(classifyBirdsEyeLevel(1, 2, false)).toBe('lower')
    expect(classifyBirdsEyeLevel(2.5, 3, false)).toBe('current')
    expect(classifyBirdsEyeLevel(1, 1.5, false)).toBe('lower')
  })

  it('fades ghosts monotonically with distance and clamps beyond seven levels', () => {
    const opacities = Array.from({ length: 7 }, (_, index) =>
      getBirdsEyeGhostOpacity(index + 1),
    )
    expect(opacities[0]).toBeCloseTo(0.3)
    expect(opacities[6]).toBeCloseTo(0.04)
    expect(opacities.every((opacity) => opacity > 0)).toBe(true)
    for (let index = 1; index < opacities.length; index += 1) {
      expect(opacities[index]).toBeLessThan(opacities[index - 1])
    }
    expect(getBirdsEyeGhostOpacity(8)).toBe(opacities[6])
  })

  it('interpolates half levels and caps ghost distance groups', () => {
    const current = 1
    const lower = getBirdsEyeGhostOpacity(1)
    const middle = getBirdsEyeGhostOpacity(1.5)
    const upper = getBirdsEyeGhostOpacity(2)
    expect(middle).toBeGreaterThan(upper)
    expect(middle).toBeLessThan(lower)
    expect(middle).toBeCloseTo((lower + upper) / 2)
    expect(getBirdsEyeGhostOpacity(0.5)).toBeCloseTo(
      (current + getBirdsEyeGhostOpacity(1)) / 2,
    )

    const buckets = new Set(
      Array.from({ length: 40 }, (_, index) =>
        getBirdsEyeGhostDistanceBucket(index / 2 + 0.5),
      ),
    )
    expect(buckets.size).toBeLessThanOrEqual(BIRDS_EYE_GHOST_MAX_GROUPS)
  })

  it('uses the displayed fluid surface rather than its placement altitude', () => {
    const table = makeTable(9)
    const lower = place({
      board: table,
      pieceID: Pieces.water1,
      at: table.center,
      altitude: 0,
    }).board
    const board = place({
      board: lower,
      pieceID: Pieces.water1,
      at: table.center,
      altitude: 1,
      uid: 'upper',
    }).board
    const piece = board.boardPieces.find((item) => item.uid === 'upper')
    if (!piece) throw new Error('Missing upper fluid')
    expect(classifyBirdsEyePiece(piece, board, 1.5, false)).toBe('current')
    expect(classifyBirdsEyePiece(piece, board, 1, true)).toBe('ghost')
    expect(classifyBirdsEyePieces(board, 1, true).get('upper')).toBe('ghost')
  })

  it('puts glyphs on the level above them, like attachments', () => {
    const board = makeTable(9)
    const glyph = {
      uid: 'glyph',
      inventoryID: Pieces.glyphPower,
      pieceCoords: board.center,
      altitude: 2,
      rotation: 0,
    }
    const wall = { ...glyph, uid: 'wall', inventoryID: Pieces.roadWall }
    expect(classifyBirdsEyePiece(glyph, board, 2, false)).toBe('hidden')
    expect(classifyBirdsEyePiece(glyph, board, 3, false)).toBe('current')
    expect(classifyBirdsEyePiece(wall, board, 2, false)).toBe('hidden')
    expect(classifyBirdsEyePiece(wall, board, 3, false)).toBe('current')
  })

  it('partitions rendered hexes and pieces without modifying canonical state', () => {
    const table = makeTable(9)
    const lower = place({
      board: table,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 0,
      uid: 'lower',
    }).board
    const board = place({
      board: lower,
      pieceID: Pieces.rock1,
      at: table.center,
      altitude: 1,
      uid: 'upper',
    }).board
    const before = structuredClone(board)
    const hidden = classifyBirdsEyePieces(board, 1, false)
    const groups = partitionBirdsEyeGeometry(
      board.boardHexes,
      board.boardPieces,
      hidden,
    )
    expect(groups.current.pieces.map((piece) => piece.uid)).toEqual(['lower'])
    expect(groups.ghost.pieces).toEqual([])
    expect(
      Object.values(groups.current.hexes).map((hex) => hex.boardPieceUID),
    ).toContain('lower')
    const withOnion = partitionBirdsEyeGeometry(
      board.boardHexes,
      board.boardPieces,
      classifyBirdsEyePieces(board, 1, true),
    )
    expect(withOnion.ghost.pieces.map((piece) => piece.uid)).toEqual(['upper'])
    expect(
      Object.values(withOnion.ghost.hexes).map((hex) => hex.boardPieceUID),
    ).toContain('upper')
    expect(board).toEqual(before)
  })
})
