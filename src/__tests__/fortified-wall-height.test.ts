import { describe, expect, it } from 'vitest'
import { pieceFootprints } from '../data/hexGrid/pieceFootprints'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import { buildupJsonFileMap } from '../data/buildupMap'
import { getFortifiedWallTopSupporters } from '../data/pieceSupport'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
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

describe('a map with a Fortified Wall', () => {
  it('can still be read after each placement', () => {
    const store = useBoundStore.getState
    const hexMap = {
      ...store().hexMap,
      shape: 'rectangle',
      width: 14,
      length: 12,
    }
    const coords = (q: number, r: number) => ({ q, r, s: -q - r })
    const wall = {
      uid: 'wall',
      inventoryID: Pieces.fortifiedWall,
      altitude: 0,
      rotation: 0,
      pieceCoords: coords(5, 5),
    }
    store().loadMap({ ...buildupJsonFileMap([wall], hexMap), hexMap })
    for (const q of [1, 2, 3]) {
      store().paintTile({
        piece: piecesSoFar[Pieces.grass1],
        clickedHexCoords: coords(q, 1),
        altitude: 0,
        rotation: 0,
      })
      const { boardPieces } = store()
      expect(boardPieces).toHaveLength(1 + q)
      expect(
        getFortifiedWallTopSupporters(boardPieces, [coords(5, 5)], 7).map(
          (piece) => piece.uid,
        ),
      ).toEqual(['wall'])
      expect(getUnsupportedPieceUIDs(store())).toEqual([])
    }
  })
})
