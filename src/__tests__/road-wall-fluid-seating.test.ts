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
import { rebuildBoardStateFromPieces } from '../data/rebuildBoardState'
import type { BoardPiece, BoardPieces, CubeCoordinate } from '../types'
import { Pieces } from '../types'
import { hexUtilsAdd, hexUtilsRotateAroundOrigin_000 } from '../utils/hex-utils'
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
  it.each([0, 1, 2, 3, 4, 5])(
    'uses the hovered Road Wall origin at rotation %i',
    (rotation) => {
      const table = makeTable()
      const pointerHex = hexAt(table, table.center, 0)
      if (!pointerHex) throw new Error('Expected the origin table hex')
      expect(
        resolvePlacement(
          piecesSoFar[Pieces.roadWall],
          pointerHex,
          rotation,
          table,
        ),
      ).toMatchObject({
        coords: table.center,
        altitude: 0,
        rotation,
        rule: 'roadWall',
      })
    },
  )

  it('uses the wall footprint over land and keeps its base on that level', () => {
    const table = makeTable()
    const board = add(table, Pieces.grass1, table.center, 0)
    const pointerHex = hexAt(board, table.center, 1)
    if (!pointerHex)
      throw new Error('Expected the grass surface under the wall')
    expect(
      resolvePlacement(piecesSoFar[Pieces.roadWall], pointerHex, 0, board),
    ).toMatchObject({
      coords: table.center,
      altitude: 0,
      rotation: 0,
      rule: 'roadWall',
    })
  })

  it('places a fluid-seated wall at level 2, supported by level-1 land beside it', () => {
    const table = makeTable()
    const clickedCoords = table.center
    const wallCoords = clickedCoords
    const fluidCoords = wallFootprint(wallCoords)
    let board = addWaterFootprint(table, fluidCoords)
    for (const coords of wallInterlocks(wallCoords)) {
      board = add(board, Pieces.grass1, coords, 0)
    }

    const pointerHex = hexAt(board, wallCoords, 1)
    if (!pointerHex) throw new Error('Expected the fluid cap under the pointer')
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

  describe.each([0, 1, 2, 3, 4, 5])('rotation %i', (rotation) => {
    // Seated at two heights: on fluid at level 1, and on fluid at level 4.
    it.each([1, 4])('on fluid at level %i: support and exact cells', (a) => {
      const { center } = makeTable()
      const tile = (
        uid: string,
        inventoryID: string,
        level: number,
        pieceCoords: CubeCoordinate,
      ): BoardPiece => ({
        uid,
        inventoryID,
        altitude: level - 1,
        rotation: 0,
        pieceCoords,
      })
      const wall = { ...wallCandidate(center, a), rotation }
      const footprint = wallFootprint(center, rotation)
      const interlocks = wallInterlocks(center, rotation)
      const ends = [-1, 4].map((q) =>
        hexUtilsAdd(
          center,
          hexUtilsRotateAroundOrigin_000({ q, r: 0, s: -q }, rotation),
        ),
      )
      const water = footprint.map((at, i) => tile(`w${i}`, 'w1', a, at))
      const grassAt = (level: number) =>
        interlocks.map((at, i) => tile(`g${i}`, 'g1', level, at))
      const supportWith = (land: BoardPiece[]) =>
        getAttachedPieceSupport(
          rebuildBoardStateFromPieces([...water, ...land, wall]),
          wall,
        )

      expect(supportWith(grassAt(a))).toEqual({ supported: true })
      const expectMissing = (land: BoardPiece[], hexes: CubeCoordinate[]) =>
        expect(supportWith(land)).toEqual({
          supported: false,
          reason: {
            code: 'missingRoadWallInterlocks',
            inventoryID: Pieces.roadWall,
            hexes: hexes.map(({ q, r, s }) => ({
              q: q + 0,
              r: r + 0,
              s: s + 0,
              altitude: a,
            })),
          },
        })
      expectMissing(grassAt(a + 1), interlocks)
      for (const [i, at] of interlocks.entries()) {
        expectMissing(
          grassAt(a).filter(({ uid }) => uid !== `g${i}`),
          [at],
        )
      }

      /** The levels at which the tile and the seated wall conflict. */
      const blocked = (
        inventoryID: string,
        at: CubeCoordinate,
        seat = water,
        from = 1,
      ) =>
        Array.from({ length: a + 7 - from }, (_, i) => from + i).filter(
          (level) => {
            const other = tile('tile', inventoryID, level, at)
            const red = [
              rebuildBoardStateFromPieces([...seat, wall, other]),
              rebuildBoardStateFromPieces([...seat, other, wall]),
            ].map(({ conflictedPieceUIDs }) =>
              conflictedPieceUIDs.includes('wall'),
            )
            expect(red[0]).toBe(red[1])
            return red[0]
          },
        )
      const levels = (from: number) =>
        Array.from({ length: a + 5 - from }, (_, i) => from + i)
      for (const at of ends) {
        expect(blocked('lf1', at)).toEqual([])
        expect(blocked('w1', at)).toEqual([])
      }
      for (const [i, at] of footprint.entries()) {
        // The tile takes this seat hex; fluid in the others still seats it.
        const seat = water.filter(({ uid }) => uid !== `w${i}`)
        expect(blocked('w1', at, seat)).toEqual(levels(a + 1))
        // A solid at level `a` here would mean it is not seated on fluid.
        expect(blocked('lf1', at, seat, a + 1)).toEqual(levels(a + 1))
      }
      for (const at of interlocks) {
        expect(blocked('lf1', at)).toEqual(levels(a + 1))
        expect(blocked('w1', at)).toEqual(levels(a + 1))
      }
    })
  })

  it('keeps a road wall over grass at its normal whole-level height', () => {
    const table = makeTable()
    const wallCoords = table.center
    let board: Board = table
    for (const coords of wallInterlocks(wallCoords)) {
      board = add(board, Pieces.grass1, coords, 0)
    }
    const pointerHex = hexAt(board, wallCoords, 0)
    if (!pointerHex) throw new Error('Expected the table hex under the pointer')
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
    expect(getAttachedPieceSupport(board, wall)).toMatchObject({
      supported: true,
    })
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

  it('keeps mixed solid and fluid seating independent of piece order', () => {
    const { center } = makeTable()
    const footprint = wallFootprint(center)
    const water = footprint.map((pieceCoords, index) => ({
      uid: `water-${index}`,
      inventoryID: Pieces.water1,
      altitude: 0,
      rotation: 0,
      pieceCoords,
    }))
    const solid = {
      uid: 'solid',
      inventoryID: Pieces.grass1,
      altitude: 0,
      rotation: 0,
      pieceCoords: footprint[0],
    }
    const wall = wallCandidate(center, 1)
    const orders = [
      [...water, solid, wall],
      [solid, ...water, wall],
      [water[0], ...water.slice(1).reverse(), solid, wall],
    ]

    for (const pieces of orders) {
      const board = rebuildBoardStateFromPieces(pieces)
      expect(
        isPieceSeatedOnFluid(wall, board.boardHexes, board.boardPieces),
      ).toBe(false)
      expect(board.conflictedPieceUIDs).not.toContain(wall.uid)
    }
  })

  it('on double-stacked fluid, the land level with its bottom is not red', () => {
    const { center } = makeTable()
    const tiles = (id: string, hexes: CubeCoordinate[]) =>
      hexes.flatMap((pieceCoords, i) =>
        [0, 1].map((altitude) => ({
          uid: `${id}-${i}-${altitude}`,
          inventoryID: id,
          altitude,
          rotation: 0,
          pieceCoords,
        })),
      )
    const wall = wallCandidate(center, 1.5)
    const board = rebuildBoardStateFromPieces([
      ...tiles('w1', wallFootprint(center)),
      ...tiles('g1', wallInterlocks(center)),
      wall,
    ])
    expect(
      isPieceSeatedOnFluid(wall, board.boardHexes, board.boardPieces),
    ).toBe(true)
    expect(board.conflictedPieceUIDs).toEqual([])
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
