import { describe, expect, it } from 'vitest'
import { getBirdsEyeDisplayedLevels } from '../data/birdsEyeVisibility'
import { getBirdsEyeGridHexes } from '../data/birdsEyeGrid'
import { HexTerrain, Pieces } from '../types'
import { genBoardHexID } from '../utils/map-utils'
import { makeTable, place } from './helpers/board'

describe("Bird's eye grid lines", () => {
  it('draws only the exposed surface of a stack when it is two levels below', () => {
    const table = makeTable(9)
    const lower = place({
      board: table,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 0,
      uid: 'lower',
    }).board
    const middle = place({
      board: lower,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 1,
      uid: 'middle',
    }).board
    const board = place({
      board: middle,
      pieceID: Pieces.grass1,
      at: table.center,
      altitude: 2,
      uid: 'top',
    }).board
    const levels = getBirdsEyeDisplayedLevels(board)

    expect(getBirdsEyeGridHexes(board.boardHexes, levels, 4, false)).toEqual([])

    const gridHexes = getBirdsEyeGridHexes(board.boardHexes, levels, 5, false)
    expect(gridHexes.map((hex) => hex.boardPieceUID)).toEqual(['top'])
  })

  it('uses half-level fluid surfaces without rounding', () => {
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
      uid: 'upper-fluid',
    }).board
    const levels = getBirdsEyeDisplayedLevels(board)

    expect(getBirdsEyeGridHexes(board.boardHexes, levels, 3.49, false)).toEqual(
      [],
    )
    expect(
      getBirdsEyeGridHexes(board.boardHexes, levels, 3.5, false).map(
        (hex) => hex.boardPieceUID,
      ),
    ).toEqual(['upper-fluid'])
  })

  it('ignores vertical clearances while retaining an overhang base', () => {
    const table = makeTable(9)
    const { q, r, s } = table.center
    const baseID = genBoardHexID({ q, r, s, altitude: 1 })
    const clearanceID = genBoardHexID({ q, r, s, altitude: 2 })
    const boardHexes = {
      ...table.boardHexes,
      [baseID]: {
        ...table.boardHexes[genBoardHexID({ q, r, s, altitude: 0 })],
        id: baseID,
        altitude: 1,
        terrain: HexTerrain.tree,
        boardPieceUID: 'tree',
      },
      [clearanceID]: {
        ...table.boardHexes[genBoardHexID({ q, r, s, altitude: 0 })],
        id: clearanceID,
        altitude: 2,
        terrain: HexTerrain.tree,
        boardPieceUID: 'tree',
        isVerticalClearanceHex: true,
      },
    }

    expect(
      getBirdsEyeGridHexes(boardHexes, new Map([['tree', 2]]), 4, true).map(
        (hex) => hex.id,
      ),
    ).toContain(baseID)
    expect(
      getBirdsEyeGridHexes(boardHexes, new Map([['tree', 2]]), 4, true).map(
        (hex) => hex.id,
      ),
    ).not.toContain(clearanceID)
  })

  it('grids empty fixed-table cells only when they are two levels below', () => {
    const table = makeTable(5)

    expect(getBirdsEyeGridHexes(table.boardHexes, new Map(), 1, true)).toEqual(
      [],
    )
    expect(
      getBirdsEyeGridHexes(table.boardHexes, new Map(), 2, true),
    ).toHaveLength(Object.keys(table.boardHexes).length)
    expect(getBirdsEyeGridHexes(table.boardHexes, new Map(), 2, false)).toEqual(
      [],
    )
  })
})
