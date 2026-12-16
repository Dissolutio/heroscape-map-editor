import { describe, expect, it } from 'vitest'
import { getAttachedPieceSupport } from '../data/attachedPieceSupport'
import {
  findBlockedHexConflicts,
  getPieceFootprintCells,
  isPieceSeatedOnFluid,
} from '../data/hexGrid/pieceCells'
import { piecesSoFar } from '../data/pieces'
import { getPlacementPreviewState } from '../data/placementPreview'
import { resolvePlacement } from '../data/placement'
import type { BoardPieces, CubeCoordinate } from '../types'
import { Pieces } from '../types'
import { hexUtilsAdd, hexUtilsRotateAroundOrigin_000 } from '../utils/hex-utils'
import { getRoadWallClickedHexCoords } from '../utils/map-utils'
import { type Board, hexAt, makeTable, place } from './helpers/board'

const wallFootprint = (origin: CubeCoordinate, rotation = 0) =>
  [0, 1, 2, 3].map((q) =>
    hexUtilsAdd(
      origin,
      hexUtilsRotateAroundOrigin_000({ q, r: 0, s: -q }, rotation),
    ),
  )

const wallInterlocks = (origin: CubeCoordinate, rotation = 0) =>
  [-1, 0, 1, 2, 3].map((q) =>
    hexUtilsAdd(
      origin,
      hexUtilsRotateAroundOrigin_000({ q, r: 1, s: -q - 1 }, rotation),
    ),
  )

function add(
  board: Board,
  pieceID: string,
  at: CubeCoordinate,
  altitude: number,
  permissive = false,
) {
  const result = place({ board, pieceID, at, altitude, permissive })
  expect(result.error).toBeUndefined()
  return result.board
}

function addWaterFootprint(board: Board, coords: CubeCoordinate[]) {
  return coords.reduce(
    (current, at) => add(current, Pieces.water1, at, 0),
    board,
  )
}

function wallCandidate(
  pieceCoords: CubeCoordinate,
  altitude: number,
  uid = 'wall',
) {
  return {
    uid,
    inventoryID: Pieces.roadWall,
    pieceCoords,
    rotation: 0,
    altitude,
  }
}

function blockedConflicts(board: Board, wall: BoardPieces[number]) {
  return findBlockedHexConflicts({
    piece: wall,
    uid: wall.uid,
    writtenHexes: [],
    boardHexes: board.boardHexes,
    boardPieces: board.boardPieces,
  })
}

describe('road wall seating on fluid', () => {
  it('places a fluid-seated wall at level 2, supported by level-2 land', () => {
    const table = makeTable()
    const clickedCoords = table.center
    const clickedHex = hexAt(table, clickedCoords, 0)
    if (!clickedHex) throw new Error('Expected the table hex under the pointer')
    const wallCoords = getRoadWallClickedHexCoords(clickedHex, 0)
    const fluidCoords = wallFootprint(wallCoords)
    const waterCoords = new Map(
      [...fluidCoords, clickedCoords].map((coords) => [
        `${coords.q},${coords.r},${coords.s}`,
        coords,
      ]),
    ).values()
    let board = addWaterFootprint(table, [...waterCoords])
    for (const coords of wallInterlocks(wallCoords)) {
      board = add(board, Pieces.grass1, coords, 1, true)
    }

    const pointerHex = hexAt(board, clickedCoords, 1)
    if (!pointerHex) throw new Error('Expected the water cap under the pointer')
    const preview = getPlacementPreviewState(
      piecesSoFar[Pieces.roadWall],
      pointerHex,
      0,
      board,
    )
    expect(preview.evaluation.status).toBe('ok')
    expect(preview.resolution).toMatchObject({
      coords: wallCoords,
      altitude: 1,
      rule: 'roadWall',
    })

    const placed = place({
      board,
      pieceID: Pieces.roadWall,
      at: wallCoords,
      altitude: 1,
    })
    expect(placed.error).toBeUndefined()
    const wall = placed.board.boardPieces.find(
      ({ inventoryID }) => inventoryID === Pieces.roadWall,
    )
    if (!wall) throw new Error('Expected the road wall to be saved')
    expect(wall.altitude).toBe(1)
    expect(
      isPieceSeatedOnFluid(
        wall,
        placed.board.boardHexes,
        placed.board.boardPieces,
      ),
    ).toBe(true)
    expect(getAttachedPieceSupport(placed.board, wall)).toMatchObject({
      supported: true,
    })
    expect(blockedConflicts(placed.board, wall)).toEqual([])

    const footprintCells = getPieceFootprintCells(
      wall,
      placed.board.boardHexes,
      placed.board.boardPieces,
    ).filter((cell) =>
      fluidCoords.some(({ q, r, s }) => cell.cell === `hex:${q},${r},${s}`),
    )
    expect(footprintCells).toHaveLength(4)
    expect(
      footprintCells.every(({ bottom, top }) => bottom === 0.5 && top === 4.5),
    ).toBe(true)
  })

  it('keeps a road wall over grass at its normal whole-level height', () => {
    const table = makeTable()
    const clickedHex = hexAt(table, table.center, 0)
    if (!clickedHex) throw new Error('Expected the table hex under the pointer')
    const wallCoords = getRoadWallClickedHexCoords(clickedHex, 0)
    const board = add(table, Pieces.grass1, table.center, 0)
    const pointerHex = hexAt(board, table.center, 1)
    if (!pointerHex) throw new Error('Expected the grass cap under the pointer')
    const resolution = resolvePlacement(
      piecesSoFar[Pieces.roadWall],
      pointerHex,
      0,
      board,
    )
    expect(resolution).toMatchObject({
      coords: wallCoords,
      altitude: 0,
      rule: 'roadWall',
    })
    const wall = wallCandidate(wallCoords, 0)
    expect(
      isPieceSeatedOnFluid(wall, board.boardHexes, board.boardPieces),
    ).toBe(false)
    const footprintCells = getPieceFootprintCells(
      wall,
      board.boardHexes,
      board.boardPieces,
    ).filter((cell) =>
      wallFootprint(wallCoords).some(
        ({ q, r, s }) => cell.cell === `hex:${q},${r},${s}`,
      ),
    )
    expect(footprintCells).toHaveLength(4)
    expect(
      footprintCells.every(({ bottom, top }) => bottom === 0 && top === 4),
    ).toBe(true)
  })

  it('seats over fluid with empty footprint cells, not mixed solid cells', () => {
    const table = makeTable()
    const coords = wallFootprint(table.center)
    const water = add(table, Pieces.water1, coords[0], 0)
    const wall = wallCandidate(table.center, 1)
    expect(
      isPieceSeatedOnFluid(wall, water.boardHexes, water.boardPieces),
    ).toBe(true)

    const mixed = add(water, Pieces.grass1, coords[1], 0)
    expect(
      isPieceSeatedOnFluid(wall, mixed.boardHexes, mixed.boardPieces),
    ).toBe(false)
  })

  it('flags a wall saved one level too low over water as a conflict', () => {
    const table = makeTable()
    const coords = wallFootprint(table.center)
    const board = addWaterFootprint(table, coords)
    const wall = wallCandidate(table.center, 0)

    expect(
      isPieceSeatedOnFluid(wall, board.boardHexes, board.boardPieces),
    ).toBe(false)
    expect(blockedConflicts(board, wall)).toEqual(
      expect.arrayContaining(
        board.boardPieces
          .filter(({ inventoryID }) => inventoryID === Pieces.water1)
          .map(({ uid }) => uid),
      ),
    )
  })

  it('flags solid land in the half level under a fluid-seated wall', () => {
    const table = makeTable()
    const coords = wallFootprint(table.center)
    let board = addWaterFootprint(table, coords)
    const wall = wallCandidate(table.center, 1)
    board = add(board, Pieces.grass1, coords[0], 1, true)

    expect(
      isPieceSeatedOnFluid(wall, board.boardHexes, board.boardPieces),
    ).toBe(true)
    expect(blockedConflicts(board, wall)).toContain(
      board.boardPieces.find(({ inventoryID }) => inventoryID === Pieces.grass1)
        ?.uid,
    )
  })
})
