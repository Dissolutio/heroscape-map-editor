import { describe, expect, it } from 'vitest'
import { getBirdsEyeDisplayedLevels } from '../data/birdsEyeVisibility'
import { getBirdsEyeGridHexes } from '../data/birdsEyeGrid'
import { HexTerrain, Pieces } from '../types'
import { getFlatTileTransform } from '../flat-tiles/converter'
import { FLAT_TILE_DECORATION_Y_OFFSET } from '../data/flatBirdsEye'
import { makeBirdsEyeGridGeometry } from '../world/BirdsEyeGridLines'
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

    expect(getBirdsEyeGridHexes(board.boardHexes, levels, 2.5, false)).toEqual(
      [],
    )
    expect(
      getBirdsEyeGridHexes(board.boardHexes, levels, 3, false).map(
        (hex) => hex.boardPieceUID,
      ),
    ).toEqual(['upper-fluid'])
  })

  it.each([
    [Pieces.swampWater3, 3],
    [Pieces.swampWater6, 6],
    [Pieces.water3, 3],
    [Pieces.lava3, 3],
    [Pieces.roadWall, 4],
  ])('draws the grid above the flat %s artwork', (pieceID, cellCount) => {
    const table = makeTable(9)
    const board = place({
      board: table,
      pieceID,
      at: table.center,
      altitude: 0,
      uid: 'piece',
    }).board
    const piece = board.boardPieces[0]
    const levels = getBirdsEyeDisplayedLevels(board)
    const gridAt = (viewingLevel: number) =>
      getBirdsEyeGridHexes(
        board.boardHexes,
        levels,
        viewingLevel,
        false,
        board.boardPieces,
      )

    const displayedLevel = levels.get(piece.uid)
    if (displayedLevel === undefined) throw new Error('Missing displayed level')
    expect(gridAt(displayedLevel + 1)).toHaveLength(0)
    const cells = gridAt(8)
    expect(cells).toHaveLength(cellCount)
    expect(cells.every((hex) => hex.boardPieceUID === piece.uid)).toBe(true)

    const geometry = makeBirdsEyeGridGeometry(cells, board.boardPieces)
    const artworkY =
      getFlatTileTransform({
        ...piece,
        boardHexes: board.boardHexes,
      }).position[1] + FLAT_TILE_DECORATION_Y_OFFSET
    const vertices = geometry.getAttribute('position')
    expect(vertices.count).toBeGreaterThan(0)
    for (let index = 0; index < vertices.count; index++) {
      expect(vertices.getY(index)).toBeGreaterThan(artworkY)
    }
    geometry.dispose()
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

  it('grids empty fixed-table cells at every level', () => {
    const table = makeTable(5)
    const count = Object.keys(table.boardHexes).length

    for (const level of [0, 1, 2]) {
      expect(
        getBirdsEyeGridHexes(table.boardHexes, new Map(), level, true),
      ).toHaveLength(count)
      expect(
        getBirdsEyeGridHexes(table.boardHexes, new Map(), level, false),
      ).toEqual([])
    }
  })

  it('leaves a piece on the viewed level without lines', () => {
    const board = place({
      board: makeTable(5),
      pieceID: Pieces.grass1,
      at: makeTable(5).center,
      altitude: 0,
      uid: 'land',
    }).board
    const levels = getBirdsEyeDisplayedLevels(board)

    expect(
      getBirdsEyeGridHexes(board.boardHexes, levels, 1, true).filter(
        (hex) => hex.boardPieceUID === 'land',
      ),
    ).toEqual([])
  })
})
