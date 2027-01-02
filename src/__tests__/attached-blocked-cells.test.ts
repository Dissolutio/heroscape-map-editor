import { replayWithConflictContacts as rebuildBoardStateFromPieces } from './helpers/replayWithConflictContacts'
/**
 * ATTACHED PIECES: BLOCKED CELLS (`blocked-hexes` in data/hexGrid/pieceFeatures.ts)
 *
 * Which hexes and levels a ladder, rope ladder, battlement and road wall
 * block, from the owner's physical rules of 2026-12-16 (road wall corrected on
 * 2026-12-27: the hexes past its ends are free). The oracle is
 * fixtures/physical-templates: grass is the land the piece holds onto, water
 * is fluid that fits, and every lava field is a cell the piece blocks. The
 * second road wall stands on fluid (see road-wall-fluid-seating.test.ts).
 *
 * Levels here are hex levels: level N is a tile saved at altitude N - 1.
 * Support (the amber flag) is unsupported-attached.test.ts.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { isAttachedPieceID } from '../data/attachedPieceSupport'
import { buildupJsonFileMap } from '../data/buildupMap'
import {
  HANGS_INTO_TABLE_MESSAGE,
  getIsBelowTable,
  isBlockedHexesPieceID,
} from '../data/hexGrid/pieceCells'
import { evaluatePlacement } from '../data/placement'
import { piecesSoFar } from '../data/pieces'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import type { BoardPiece, CubeCoordinate, HexMap } from '../types'
import { Pieces } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { type Board, makeTable, place } from './helpers/board'

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))

const ROTATIONS = [0, 1, 2, 3, 4, 5]
const [E, SE, SW, W] = [0, 1, 2, 3]
const C = makeTable().center

const saved = (
  uid: string,
  inventoryID: string,
  altitude: number,
  pieceCoords: CubeCoordinate = C,
  rotation = 0,
): BoardPiece => ({ uid, inventoryID, altitude, rotation, pieceCoords })

/** Walk from C: one step per direction, each turned by `rotation`. */
const walk = (rotation: number, ...directions: number[]) => {
  const { q, r, s } = directions.reduce<CubeCoordinate>(
    (coords, direction) =>
      hexUtilsAdd(coords, HEX_DIRECTIONS[(direction + rotation) % 6]),
    C,
  )
  return { q: q + 0, r: r + 0, s: s + 0 }
}

/** The conflicted pieces. Support is not checked, so no table is needed. */
const redOf = (...pieces: BoardPiece[]) =>
  rebuildBoardStateFromPieces(pieces).conflictedPieceUIDs.sort()

const isPair = (first: BoardPiece, second: BoardPiece) => {
  const red = redOf(first, second)
  // Either both are red or neither, and the saved order does not matter.
  expect(redOf(second, first)).toEqual(red)
  expect([0, 2]).toContain(red.length)
  return red.length === 2
}

/** The levels, from `levels`, at which a 1-hex tile conflicts with `piece`. */
const blockedLevels = (
  piece: BoardPiece,
  tileID: string,
  at: CubeCoordinate,
  levels: number[],
) =>
  levels.filter((level) => isPair(piece, saved('tile', tileID, level - 1, at)))

const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index)

describe('owner template maps', () => {
  const load = (file: string) => {
    const { hexMap, boardPieces } = JSON.parse(
      readFileSync(
        resolve(
          process.cwd(),
          'src/__tests__/fixtures/physical-templates',
          file,
        ),
        'utf8',
      ),
    ) as { hexMap: HexMap; boardPieces: BoardPiece[] }
    const board = buildupJsonFileMap(boardPieces, hexMap)
    expect(board.boardPieces).toHaveLength(boardPieces.length)
    const of = (...ids: string[]) =>
      board.boardPieces.filter(({ inventoryID }) => ids.includes(inventoryID))
    return {
      hexMap,
      pieces: board.boardPieces,
      attached: board.boardPieces.filter(({ inventoryID }) =>
        isAttachedPieceID(inventoryID),
      ),
      lava: of('lf1'),
      fits: of('g1', 'g2', 'w1'),
      water: of('w1'),
    }
  }
  const name = ({ uid, inventoryID, altitude, pieceCoords }: BoardPiece) =>
    `${inventoryID} ${uid} at ${pieceCoords.q},${pieceCoords.r} level ${altitude + 1}`

  describe.each([
    // file, attached pieces, lava fields, grass and water tiles, the attached
    // pieces red against the table by design, and the ones no lava field is in
    // the way of
    ['Ladder_Template_Map.json', 3, 5, 9, [], ['Ovam9150jC']],
    // One is hooked at level 1, so it hangs into the table.
    ['Rope_Ladder_Template.json', 3, 8, 23, ['hmOHA6eisl'], []],
    ['Battlement_Template_Map.json', 2, 17, 1, [], []],
    ['RoadWall_Template_Map.json', 2, 67, 14, [], []],
  ])('%s', (file, attachedCount, lavaCount, fitCount, intoTable, clear) => {
    const { hexMap, pieces, attached, lava, fits, water } = load(file)
    /** Whether an attached piece, on the fluid that seats it, blocks `tile`. */
    const isBlocked = (tile: BoardPiece) =>
      attached.some((piece) => {
        const seat = water.filter(({ uid }) => uid !== tile.uid)
        const red = redOf(...seat, piece, tile)
        // The saved order does not matter.
        expect(redOf(...seat, tile, piece)).toEqual(red)
        return red.includes(tile.uid)
      })

    it('is fully covered by this test', () => {
      expect([attached.length, lava.length, fits.length]).toEqual([
        attachedCount,
        lavaCount,
        fitCount,
      ])
      expect(pieces).toHaveLength(attachedCount + lavaCount + fitCount)
    })

    it('blocks every lava field', () => {
      expect(lava.filter((tile) => !isBlocked(tile)).map(name)).toEqual([])
    })

    it('blocks no grass or water', () => {
      expect(fits.filter(isBlocked).map(name)).toEqual([])
    })

    it('without the lava, only a rope ladder hanging into the table is red', () => {
      expect(redOf(...fits, ...attached)).toEqual(intoTable)
      expect(attached.filter(getIsBelowTable).map(({ uid }) => uid)).toEqual(
        intoTable,
      )
    })

    it('without the lava, no piece is amber', () => {
      const board = buildupJsonFileMap([...fits, ...attached], hexMap)
      expect(board.boardPieces).toHaveLength(fits.length + attached.length)
      expect(getUnsupportedPieceUIDs(board)).toEqual([])
    })

    it('the whole map: every lava field and attached piece in its way is red', () => {
      const red = redOf(...pieces)
      expect(
        [...attached, ...lava]
          .filter(({ uid }) => !red.includes(uid))
          .map(({ uid }) => uid),
      ).toEqual(clear)
    })
  })
})

it('attached pieces and Laur jungle pieces declare blocked hexes', () => {
  // The Laur jungle (laur-jungle-cells.test.ts) declares them with `ownsHex`.
  const laurJungle: string[] = [
    Pieces.laurPalm13,
    Pieces.laurPalm14,
    Pieces.laurPalm15,
    Pieces.laurBrush10,
    Pieces.swampBrush10,
  ]
  expect(
    Object.keys(piecesSoFar).filter((id) => isBlockedHexesPieceID(id)),
  ).toEqual(
    Object.keys(piecesSoFar).filter(
      (id) => isAttachedPieceID(id) || laurJungle.includes(id),
    ),
  )
})

/**
 * Each piece at its first level L (saved at L - 1): the walk to each hex,
 * the blocked levels relative to L, and whether fluid fits at the lowest one.
 */
const CASES: {
  id: string
  level: number
  higher: number
  blocks: [path: number[], from: number, to: number, fluidFits: boolean][]
  free: number[][]
}[] = [
  {
    id: Pieces.ladder,
    level: 2,
    higher: 9,
    blocks: [[[], 0, 2, false]],
    free: [[E], [SE], [W]],
  },
  {
    id: Pieces.ropeLadder,
    level: 6,
    higher: 9,
    blocks: [
      [[E], -5, 1, true],
      [[], 1, 1, false],
    ],
    free: [[SE], [W], [E, E]],
  },
  {
    id: Pieces.battlement,
    level: 1,
    higher: 4,
    blocks: [
      [[], 0, 5, false],
      [[E], 1, 5, false],
    ],
    free: [[SE], [W], [E, E]],
  },
  {
    id: Pieces.roadWall,
    level: 1,
    higher: 4,
    blocks: [
      // Fluid under a too-low wall conflicts; fluid seating is tested separately.
      ...[[], [E], [E, E], [E, E, E]].map(
        (path): [number[], number, number, boolean] => [path, 0, 3, false],
      ),
      ...[[SW], [SE], [E, SE], [E, E, SE], [E, E, E, SE]].map(
        (path): [number[], number, number, boolean] => [path, 1, 3, false],
      ),
    ],
    // Past each end, first in the wall's own row (template of 2026-12-27).
    free: [[W], [E, E, E, E], [W, SW], [E, E, E, E, SE], [5]],
  },
]

describe.each(CASES)('$id', ({ id, level, higher, blocks, free }) => {
  it.each(
    ROTATIONS.flatMap((rotation) => [
      [rotation, level],
      [rotation, higher],
    ]),
  )('rotation %i, first level %i: exact cells', (rotation, first) => {
    const piece = saved('piece', id, first - 1, C, rotation)
    const levels = range(1, first + 7)
    for (const [path, from, to, fluidFits] of blocks) {
      const at = walk(rotation, ...path)
      const solid = range(first + from, first + to)
      expect(blockedLevels(piece, 'lf1', at, levels), `${path}`).toEqual(solid)
      expect(blockedLevels(piece, 'w1', at, levels), `${path}`).toEqual(
        fluidFits ? solid.slice(1) : solid,
      )
    }
    for (const path of free) {
      const at = walk(rotation, ...path)
      expect(blockedLevels(piece, 'lf1', at, levels), `${path}`).toEqual([])
    }
  })
})

it('a second fluid on the one that fits reaches the bottom of the piece', () => {
  const low = saved('low', 'w1', 0)
  const second = saved('second', 'w1', 1) // a half level up: hex 1.5
  // Hooked at level 6, hanging in C down to level 1.
  const rope = saved('rope', Pieces.ropeLadder, 5, walk(0, W))
  expect(redOf(low, rope)).toEqual([])
  expect(redOf(low, second, rope)).toEqual(['rope', 'second'])
  // Held by fluid: two fluids fill one level, so both fit under the top.
  const held = saved('held', Pieces.battlement, 0, walk(0, W), 0)
  expect(redOf(low, second, held)).toEqual([])
})

it.each(ROTATIONS)('rotation %i: no fluid fits under a battlement', (r) => {
  for (const level of [1, 4]) {
    const battlement = saved('battlement', Pieces.battlement, level - 1, C, r)
    const water = (at: CubeCoordinate) => saved('water', 'w1', level - 1, at)
    expect(redOf(battlement, water(C))).toEqual(['battlement', 'water'])
    // Fluid is land: beside it, at the level it holds onto, it is not blocked.
    expect(redOf(battlement, water(walk(r, E)))).toEqual([])
  }
})

describe('rope ladder and the table', () => {
  const rope = (top: number) => saved('rope', Pieces.ropeLadder, top - 1)

  it.each(range(1, 5))('hooked at level %i: allowed, and red', (top) => {
    const placed = place({
      board: makeTable(),
      pieceID: Pieces.ropeLadder,
      at: C,
      altitude: top - 1,
      uid: 'rope',
    })
    expect(placed.error).toBeUndefined()
    expect(placed.board.boardPieces.map(({ uid }) => uid)).toEqual(['rope'])
    const land = range(1, top).map((level) =>
      saved(`land${level}`, 'g1', level - 1),
    )
    expect(redOf(...land, rope(top))).toEqual(['rope'])
    expect(getIsBelowTable(rope(top))).toBe(true)
  })

  it('hooked at level 6 or higher: not red', () => {
    for (const top of [6, 7, 9]) {
      expect(redOf(rope(top))).toEqual([])
      expect(getIsBelowTable(rope(top))).toBe(false)
    }
  })

  it('no other attached piece conflicts with the table', () => {
    for (const id of [Pieces.ladder, Pieces.battlement, Pieces.roadWall]) {
      expect(redOf(saved('piece', id, 0))).toEqual([])
    }
    // On the rim: held by the table hex, one level below the first.
    for (const id of [Pieces.battlement, Pieces.roadWall]) {
      expect(redOf(saved('piece', id, -1))).toEqual([])
    }
  })

  it('says why', () => {
    expect(HANGS_INTO_TABLE_MESSAGE).toBe('Hangs into the table')
  })
})

describe('ladder on ladder', () => {
  const ladder = (uid: string, altitude: number, rotation = 0) =>
    saved(uid, Pieces.ladder, altitude, C, rotation)

  it.each(ROTATIONS)('rotation %i: only same-facing ones stack', (rotation) => {
    const low = ladder('low', 1, rotation)
    for (const other of ROTATIONS) {
      const conflict = other !== rotation
      // Plugged into the connectors of `low`, or `low` into its own.
      expect(isPair(low, ladder('high', 3, other))).toBe(conflict)
      expect(isPair(ladder('high', 3, rotation), ladder('low', 1, other))).toBe(
        conflict,
      )
      // Clear of the connectors.
      expect(isPair(low, ladder('far', 4, other))).toBe(false)
    }
  })

  it('a stack blocks land at the connectors of its top ladder only', () => {
    const stack = [ladder('low', 0), ladder('mid', 2), ladder('top', 4)]
    expect(redOf(...stack)).toEqual([])
    expect(redOf(...stack, saved('land', 'g1', 6))).toEqual(['land', 'top'])
    expect(redOf(...stack, saved('land', 'g1', 7))).toEqual([])
  })
})

it('other attached pieces do not conflict with each other', () => {
  const all = [Pieces.battlement, Pieces.roadWall, Pieces.ropeLadder].flatMap(
    (id) => ROTATIONS.map((r) => saved(`${id}${r}`, id, 5, C, r)),
  )
  expect(redOf(...all, saved('ladder', Pieces.ladder, 5))).toEqual([])
})

it('blocks land only: anything else in a blocked hex conflicts as before', () => {
  const at = walk(0, E)
  const others = [
    Pieces.glyphPower,
    Pieces.cannon,
    Pieces.tree10,
    Pieces.outcrop1,
    Pieces.castleBaseEnd,
    Pieces.castleWallEnd,
    Pieces.laurWallSquarePillar,
    Pieces.shipWall,
  ]
  for (const id of others) {
    for (const level of [1, 2, 6, 7]) {
      const other = saved('other', id, level - 1, at)
      for (const attached of [
        saved('rope', Pieces.ropeLadder, 5),
        saved('battlement', Pieces.battlement, 0, at),
        saved('road', Pieces.roadWall, 0),
      ]) {
        expect(isPair(attached, other), `${id} ${attached.uid}`).toBe(false)
      }
    }
    // A ladder shares its own 2 levels with nothing, but its connector level
    // blocks land only.
    const ladder = saved('ladder', Pieces.ladder, 0, at)
    expect(isPair(ladder, saved('other', id, 0, at)), id).toBe(
      id !== Pieces.glyphPower,
    )
    expect(isPair(ladder, saved('other', id, 2, at)), id).toBe(false)
  }
  // Wall walk is land.
  const walkTile = saved('walk', Pieces.wallWalk1, 1, at)
  expect(isPair(saved('rope', Pieces.ropeLadder, 5), walkTile)).toBe(true)
})

describe('strict placement', () => {
  const { boardHexes } = makeTable()
  const board = (...pieces: BoardPiece[]): Board =>
    rebuildBoardStateFromPieces(pieces, boardHexes)

  it.each(CASES)('$id and land in its way refuse each other', (testCase) => {
    const { id, level, blocks } = testCase
    const piece = saved('piece', id, level - 1)
    for (const [path, from, , fluidFits] of blocks) {
      const at = walk(0, ...path)
      const altitude = level + from - 1
      // A floor one level down, so only the attached piece can refuse land.
      const floor = altitude > 0 ? [saved('floor', 'g1', altitude - 1, at)] : []
      expect(redOf(...floor, piece), `${path}`).toEqual([])

      const before = board(...floor, piece)
      const land = place({ board: before, pieceID: 'lf1', at, altitude })
      expect(land.error, `${path}`).toBeDefined()
      expect(land.board).toEqual({
        boardHexes: before.boardHexes,
        boardPieces: before.boardPieces,
      })
      const fluid = place({ board: before, pieceID: 'w1', at, altitude })
      expect(fluid.error === undefined, `${path}`).toBe(fluidFits)

      for (const [tile, isAllowed] of [
        ['lf1', false],
        ['w1', fluidFits],
      ] as const) {
        const under = saved('tile', tile, altitude, at)
        const attached = place({
          board: board(...floor, under),
          pieceID: id,
          at: C,
          altitude: level - 1,
        })
        expect(attached.error === undefined, `${path} ${tile}`).toBe(isAllowed)
      }
    }
  })

  it('a ladder plugs into a ladder that faces the same way only', () => {
    const before = board(saved('low', Pieces.ladder, 0, C, 2))
    for (const rotation of ROTATIONS) {
      const { error } = place({
        board: before,
        pieceID: Pieces.ladder,
        at: C,
        altitude: 2,
        rotation,
      })
      expect(error === undefined).toBe(rotation === 2)
    }
  })

  it('the placement preview is red for a rope ladder below level 6', () => {
    const preview = (altitude: number) =>
      evaluatePlacement(board(), {
        piece: piecesSoFar[Pieces.ropeLadder],
        coords: C,
        altitude,
        rotation: 0,
        rule: 'ropeLadder',
      })
    expect(preview(4)).toMatchObject({
      status: 'conflict',
      reason: HANGS_INTO_TABLE_MESSAGE,
    })
    expect(preview(5)).toMatchObject({ status: 'ok' })
  })

  it('the placement preview sees land outside the template and below', () => {
    // The rope ladder's lowest solid cell: 5 levels down, one hex over.
    const before = board(saved('low', 'lf1', 0, walk(0, E)))
    const resolution = {
      piece: piecesSoFar[Pieces.ropeLadder],
      coords: C,
      altitude: 5,
      rotation: 0,
      rule: 'ropeLadder',
    } as const
    expect(evaluatePlacement(before, resolution)).toMatchObject({
      status: 'conflict',
      displacedUIDs: ['low'],
    })
    expect(
      evaluatePlacement(before, { ...resolution, rotation: 1 }),
    ).toMatchObject({ status: 'ok', displacedUIDs: [] })
  })
})
