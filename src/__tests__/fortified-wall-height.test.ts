import { describe, expect, it } from 'vitest'
import { pieceFootprints } from '../data/hexGrid/pieceFootprints'
import { piecesSoFar } from '../data/pieces'
import { Pieces } from '../types'
import { HEXGRID_HEX_HEIGHT } from '../utils/constants'
import {
  FORTIFIED_WALL_HEIGHT_LEVELS,
  FORTIFIED_WALL_HEIGHT_SCALE,
  FORTIFIED_WALL_MODEL_HEIGHT,
} from '../world/fortifiedWallHeight'
import { makeTable, place } from './helpers/board'

describe('Fortified Wall height', () => {
  it('scales the model to exactly seven levels high', () => {
    expect(
      FORTIFIED_WALL_HEIGHT_SCALE * FORTIFIED_WALL_MODEL_HEIGHT,
    ).toBeCloseTo(FORTIFIED_WALL_HEIGHT_LEVELS * HEXGRID_HEX_HEIGHT)
  })

  it('uses the seven-level height in its placement and edge/node footprint', () => {
    expect(piecesSoFar[Pieces.fortifiedWall].height).toBe(
      FORTIFIED_WALL_HEIGHT_LEVELS,
    )
    expect(
      Object.values(pieceFootprints[Pieces.fortifiedWall]).every(
        (height) => height === FORTIFIED_WALL_HEIGHT_LEVELS,
      ),
    ).toBe(true)
  })

  it('writes seven blocked levels into each of its eight hex columns', () => {
    const table = makeTable()
    const placed = place({
      board: table,
      pieceID: Pieces.fortifiedWall,
      at: table.center,
      altitude: 0,
      uid: 'wall',
    })
    expect(placed.error).toBeUndefined()

    const columns = new Map<string, number[]>()
    for (const hex of Object.values(placed.board.boardHexes)) {
      if (hex.boardPieceUID !== 'wall') continue
      const key = `${hex.q},${hex.r},${hex.s}`
      const levels = columns.get(key) ?? []
      levels.push(hex.altitude)
      columns.set(key, levels)
    }

    expect(columns.size).toBe(piecesSoFar[Pieces.fortifiedWall].size)
    for (const levels of columns.values()) {
      expect(levels.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7])
    }
  })
})
