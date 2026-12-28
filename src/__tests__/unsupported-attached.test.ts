/**
 * UNSUPPORTED ATTACHED PIECES (data/attachedPieceSupport.ts)
 *
 * The derived amber rules for pieces that hang on land beside them, from the
 * owner's physical rules of 2026-12-13, and the Ship Wall cascade:
 *
 * - Rope ladder: land at its own hex, at its first level.
 * - Battlement: land at the hex in its rotation direction.
 * - Ladder: land in its rotation direction at either of its two levels; one
 *   anchored ladder holds the whole stack. Only ladders that face the same way
 *   stack (2026-12-14).
 * - Road wall: land at all 5 hexes along its side.
 * - Land is solid, fluid and wall walk; not castle wall, not castle base.
 * - Holding onto amber land does not count.
 *
 * fixtures/physical-templates holds the owner's template map for each piece.
 * Grass is the land the piece holds onto, water is fluid that fits, and lava
 * field marks a cell the piece blocks. Blocked cells are not checked here, so
 * the lava fields are removed first.
 *
 * These rules are amber only: strict placement still accepts every piece.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  getAttachedPieceSupport,
  isAttachedPieceID,
} from '../data/attachedPieceSupport'
import { buildupJsonFileMap } from '../data/buildupMap'
import { getPieceSupport } from '../data/pieceSupport'
import { piecesSoFar } from '../data/pieces'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { getShipDeckHexes } from '../data/shipDeck'
import { evaluateShipWallSupport } from '../data/shipWallSupport'
import { getUnsupportedReasonText } from '../data/supportReasonText'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import type { BoardPiece, CubeCoordinate, HexMap } from '../types'
import { Pieces } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { hexAt, makeTable, place } from './helpers/board'

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))

const ROTATIONS = [0, 1, 2, 3, 4, 5]
const C = makeTable().center

const hexMap: HexMap = {
  id: 'unsupported-attached',
  name: 'Unsupported attached pieces',
  author: '',
  version: 1,
  shape: 'rectangle',
  width: 15,
  length: 15,
}

const saved = (
  uid: string,
  inventoryID: string,
  altitude: number,
  pieceCoords: CubeCoordinate = C,
  rotation = 0,
): BoardPiece => ({ uid, inventoryID, altitude, rotation, pieceCoords })

const load = (pieces: BoardPiece[], map = hexMap) =>
  buildupJsonFileMap(pieces, map)

const amberOf = (pieces: BoardPiece[], map = hexMap) =>
  getUnsupportedPieceUIDs(load(pieces, map)).sort()

/** The neighbor of `coords` in direction `rotation`. */
const toward = (coords: CubeCoordinate, rotation: number, steps = 1) => {
  let result = coords
  for (let step = 0; step < steps; step += 1) {
    result = hexUtilsAdd(result, HEX_DIRECTIONS[rotation % 6])
  }
  return { q: result.q + 0, r: result.r + 0, s: result.s + 0 }
}

/** Grass from the table up to hex level `top`, so the top tile is held. */
const column = (uid: string, coords: CubeCoordinate, top: number) =>
  Array.from({ length: top }, (_, altitude) =>
    saved(`${uid}-${altitude + 1}`, 'g1', altitude, coords),
  )

const without = (pieces: BoardPiece[], ...uids: string[]) =>
  pieces.filter(({ uid }) => !uids.includes(uid))

/** The reason the piece is amber, cascade included; undefined if it is not. */
function reasonOf(pieces: BoardPiece[], uid: string) {
  const board = load(pieces)
  const amber = new Set(getUnsupportedPieceUIDs(board))
  const piece = board.boardPieces.find((candidate) => candidate.uid === uid)
  if (!piece) throw new Error(`Missing ${uid}`)
  const support = getAttachedPieceSupport(board, piece, {
    isSupportedProvider: (provider) => !amber.has(provider),
  })
  if (!support) throw new Error(`${uid} is not an attached piece`)
  return support.supported ? undefined : support.reason
}

/** RoadWall_Template_Map.json: each land tile, and the road wall it holds. */
const ROAD_WALL_HELD_BY: Record<string, string> = {
  // The wall on the table
  'ucSUOET-5Z': 'dyH8bL0juZ',
  SmNcCBlDLz: 'dyH8bL0juZ',
  '7CDtLl1e5R': 'dyH8bL0juZ',
  jmKfKXQcUw: 'dyH8bL0juZ',
  'n_I5CC-pLW': 'dyH8bL0juZ',
  // The wall on fluid
  m9woW0Uvp4: '0GjO3g16Y7',
  a69zprwGSO: '0GjO3g16Y7',
  YHd_KOFML4: '0GjO3g16Y7',
  TUHifExiv2: '0GjO3g16Y7',
  Gud6k7nEz9: '0GjO3g16Y7',
}

describe('owner template maps', () => {
  const template = (file: string) => {
    const map = JSON.parse(
      readFileSync(
        resolve(
          process.cwd(),
          'src/__tests__/fixtures/physical-templates',
          file,
        ),
        'utf8',
      ),
    ) as { hexMap: HexMap; boardPieces: BoardPiece[] }
    const pieces = map.boardPieces.filter(
      ({ inventoryID }) => inventoryID !== 'lf1',
    )
    const attached = pieces
      .filter(({ inventoryID }) => isAttachedPieceID(inventoryID))
      .map(({ uid }) => uid)
      .sort()
    return { hexMap: map.hexMap, pieces, attached }
  }

  it.each([
    // file, attached pieces, the land that holds them
    ['Rope_Ladder_Template.json', 3, ['sY6HYOSRZD', '3pqopWatrD']],
    ['Battlement_Template_Map.json', 2, ['m4X3n40oAF']],
    [
      'Ladder_Template_Map.json',
      3,
      // The last two rest on the first, so they would go amber without it.
      ['Re1M4kZdYE', 'Oni8fTWY_9', '0P8OJHwPgN', 'nnIjxqNDBz'],
    ],
    ['RoadWall_Template_Map.json', 2, Object.keys(ROAD_WALL_HELD_BY)],
  ])('%s: held as built, amber without its land', (file, count, landUIDs) => {
    const { hexMap: map, pieces, attached } = template(file)
    expect(attached).toHaveLength(count)
    expect(amberOf(pieces, map)).toEqual([])

    const removed = without(pieces, ...landUIDs)
    expect(removed).toHaveLength(pieces.length - landUIDs.length)
    expect(amberOf(removed, map)).toEqual(attached)
  })

  it('RoadWall_Template_Map.json: each of the 5 land tiles of each wall is needed', () => {
    const { hexMap: map, pieces } = template('RoadWall_Template_Map.json')
    const land = pieces.filter(({ inventoryID }) => inventoryID === 'g1')
    expect(land).toHaveLength(10)
    for (const { uid } of land) {
      expect(amberOf(without(pieces, uid), map)).toEqual([
        ROAD_WALL_HELD_BY[uid],
      ])
    }
  })

  it('Ladder_Template_Map.json: the level-1 grass does not hold the bottom ladder', () => {
    const { hexMap: map, pieces } = template('Ladder_Template_Map.json')
    // Without the top ladder, the bottom one has land beside it only at level
    // 1, below its own levels 2 and 3.
    expect(amberOf(without(pieces, 'FBzdmH09O3'), map)).toEqual(['aIx-PhF6ne'])
  })
})

describe('rope ladder', () => {
  it.each(ROTATIONS)('rotation %i: held by its own hex', (rotation) => {
    const pieces = [
      ...column('land', C, 6),
      saved('rope', Pieces.ropeLadder, 5, C, rotation),
    ]
    expect(amberOf(pieces)).toEqual([])

    const removed = without(pieces, 'land-6')
    expect(amberOf(removed)).toEqual(['rope'])
    expect(reasonOf(removed, 'rope')).toEqual({
      code: 'missingLandInterlock',
      inventoryID: Pieces.ropeLadder,
      hexes: [{ ...C, altitude: 6 }],
    })
  })
})

describe('battlement', () => {
  it.each(ROTATIONS)('rotation %i: held by the hex it faces', (rotation) => {
    const held = toward(C, rotation)
    const pieces = [
      ...column('land', held, 2),
      saved('battlement', Pieces.battlement, 1, C, rotation),
    ]
    expect(amberOf(pieces)).toEqual([])

    const removed = without(pieces, 'land-2')
    expect(amberOf(removed)).toEqual(['battlement'])
    expect(reasonOf(removed, 'battlement')).toEqual({
      code: 'missingLandInterlock',
      inventoryID: Pieces.battlement,
      hexes: [{ ...held, altitude: 2 }],
    })
  })

  it('land on every other side does not hold it', () => {
    const pieces = [
      ...[1, 2, 3, 4, 5].flatMap((side) =>
        column(`side${side}`, toward(C, side), 1),
      ),
      saved('battlement', Pieces.battlement, 0),
    ]
    expect(amberOf(pieces)).toEqual(['battlement'])
  })
})

describe('what counts as land', () => {
  /** Both pieces hang on C at `altitude`, from inside and from the west. */
  const hanging = (altitude: number) => [
    saved('rope', Pieces.ropeLadder, altitude),
    saved('battlement', Pieces.battlement, altitude, toward(C, 3), 0),
  ]

  it('a castle wall does not hold a rope ladder or battlement; wall walk on it does', () => {
    const wall = saved('wall', Pieces.castleWallStraight, 0)
    const board = load([wall])
    const levels = Object.values(board.boardHexes)
      .filter((hex) => hex.boardPieceUID === 'wall')
      .map((hex) => hex.altitude)
    expect(levels.length).toBeGreaterThan(1)
    // Every level the wall fills: its base hex and its clearance hexes.
    for (const level of levels) {
      expect(hexAt(board, C, level)?.terrain).toBe('castleWall')
      expect(amberOf([wall, ...hanging(level - 1)])).toEqual([
        'battlement',
        'rope',
      ])
    }

    const top = Math.max(...levels)
    const walk = saved('walk', Pieces.wallWalk1, top)
    expect(amberOf([wall, walk, ...hanging(top)])).toEqual([])
  })

  it('a castle base does not hold them', () => {
    const base = saved('base', Pieces.castleBaseStraight, 0)
    const [hex] = Object.values(load([base]).boardHexes).filter(
      ({ boardPieceUID }) => boardPieceUID === 'base',
    )
    expect(hex.terrain).toBe('castleBase')
    expect(amberOf([base, ...hanging(hex.altitude - 1)])).toEqual([
      'battlement',
      'rope',
    ])
  })

  it('fluid holds them, at a half level too', () => {
    const water = saved('water', 'w1', 0)
    expect(amberOf([water, ...hanging(0)])).toEqual([])
    const half = saved('half', 'w1', 1)
    expect(hexAt(load([water, half]), C, 1.5)?.terrain).toBe('water')
    expect(amberOf([water, half, ...hanging(0.5)])).toEqual([])
  })

  it('amber land does not hold them', () => {
    const floating = saved('floating', 'g1', 3)
    const pieces = [floating, ...hanging(3)]
    expect(amberOf(pieces)).toEqual(['battlement', 'floating', 'rope'])
    expect(amberOf([...column('land', C, 3), ...pieces])).toEqual([])

    const board = load(pieces)
    const amber = new Set(getUnsupportedPieceUIDs(board))
    const rope = board.boardPieces.find(({ uid }) => uid === 'rope')
    if (!rope) throw new Error('Missing rope')
    expect(getUnsupportedReasonText(board, rope, amber)).toBe(
      'Interlocked with unsupported pieces',
    )
  })
})

describe('ladder', () => {
  const ladder = (uid: string, altitude: number, rotation = 0) =>
    saved(uid, Pieces.ladder, altitude, C, rotation)
  /** Grounded 3-high stack: levels 1-2, 3-4 and 5-6. */
  const stack = [ladder('low', 0), ladder('mid', 2), ladder('top', 4)]
  const all = ['low', 'mid', 'top']

  it.each(ROTATIONS)(
    'rotation %i: held by the hex it faces, at either level',
    (rotation) => {
      const held = toward(C, rotation)
      const pieces = [
        ...column('land', held, 3),
        saved('floor', 'g1', 0),
        ladder('ladder', 1, rotation),
      ]
      expect(amberOf(pieces)).toEqual([])
      expect(amberOf(without(pieces, 'land-3'))).toEqual([])

      const removed = without(pieces, 'land-3', 'land-2')
      expect(amberOf(removed)).toEqual(['ladder'])
      expect(reasonOf(removed, 'ladder')).toEqual({
        code: 'ladderStackNotAnchored',
        inventoryID: Pieces.ladder,
        hexes: [
          { ...held, altitude: 2 },
          { ...held, altitude: 3 },
        ],
      })
    },
  )

  it('land only below or only above its levels does not hold it', () => {
    const E = toward(C, 0)
    expect(amberOf([...column('land', E, 2), ladder('ladder', 2)])).toEqual([
      'ladder',
    ])
    // A 2-hex tile at level 3 reaches over E, above the ladder's levels 1-2.
    const over = [
      ...column('post', toward(C, 0, 2), 2),
      saved('over', 'g2', 2, E),
    ]
    expect(hexAt(load(over), E, 3)?.terrain).toBe('grass')
    expect(amberOf([...over, ladder('ladder', 0)])).toEqual(['ladder'])
    expect(amberOf([...over, ladder('ladder', 1)])).toEqual([])
  })

  it.each([
    ['bottom', 1],
    ['middle', 3],
    ['top', 5],
  ])('a stack anchored only at the %s is held', (_, level) => {
    // One tile beside the stack at `level`, standing on a post one hex out.
    const E = toward(C, 0)
    const anchor = [
      ...column('post', toward(C, 0, 2), level - 1),
      saved('anchor', 'g2', level - 1, E),
    ]
    const pieces = [...anchor, ...stack]
    expect(amberOf(pieces)).toEqual([])
    expect(amberOf(without(pieces, 'anchor'))).toEqual(all)
  })

  it('a stack on the table or on land, with no anchor, is all amber', () => {
    expect(amberOf(stack)).toEqual(all)
    const raised = stack.map((piece) => ({
      ...piece,
      altitude: piece.altitude + 1,
    }))
    expect(amberOf([saved('floor', 'g1', 0), ...raised])).toEqual(all)
    expect(reasonOf(stack, 'mid')).toEqual({
      code: 'ladderStackNotAnchored',
      inventoryID: Pieces.ladder,
      hexes: [1, 2, 3, 4, 5, 6].map((altitude) => ({
        ...toward(C, 0),
        altitude,
      })),
    })
  })

  it('a stack whose only anchor goes amber is amber', () => {
    const pieces = [...column('land', toward(C, 0), 5), ...stack]
    expect(amberOf(pieces)).toEqual([])
    // Only level 5 is left beside the stack, and nothing holds it up.
    expect(
      amberOf(without(pieces, 'land-1', 'land-2', 'land-3', 'land-4')),
    ).toEqual(['land-5', ...all])
  })

  it.each([
    ['bottom', 0, 2],
    ['top', 2, 0],
  ])(
    'touching ladders that face different ways do not stack: only the %s one is held',
    (_, heldAltitude, looseAltitude) => {
      const anchor = column('land', toward(C, 0), heldAltitude + 1)
      const pair = (looseRotation: number) => [
        ...anchor,
        ladder('held', heldAltitude, 0),
        ladder('loose', looseAltitude, looseRotation),
      ]
      expect(amberOf(pair(0))).toEqual([])
      for (const rotation of [1, 2, 3, 4, 5]) {
        expect(amberOf(pair(rotation))).toEqual(['loose'])
        // Its own interlock is enough.
        expect(
          amberOf([
            ...pair(rotation),
            ...column('own', toward(C, rotation), looseAltitude + 1),
          ]),
        ).toEqual([])
      }
      expect(reasonOf(pair(2), 'loose')).toEqual({
        code: 'ladderStackNotAnchored',
        inventoryID: Pieces.ladder,
        hexes: [1, 2].map((level) => ({
          ...toward(C, 2),
          altitude: looseAltitude + level,
        })),
      })
    },
  )

  it('a ladder facing another way splits the stack around it', () => {
    const pieces = [
      ...column('land', toward(C, 0), 1),
      ladder('low', 0),
      ladder('mid', 2, 3),
      ladder('top', 4),
    ]
    expect(amberOf(pieces)).toEqual(['mid', 'top'])
  })

  it('a gap splits a stack', () => {
    const pieces = [...column('land', toward(C, 0), 1), ...stack]
    expect(amberOf(pieces)).toEqual([])
    expect(amberOf(without(pieces, 'mid'))).toEqual(['top'])
  })
})

describe('road wall', () => {
  /** Spelled out from the brief: O + SW, then + SE of each footprint hex. */
  const interlocksOf = (rotation: number) => [
    toward(C, rotation + 2),
    ...[0, 1, 2, 3].map((steps) =>
      toward(toward(C, rotation, steps), rotation + 1),
    ),
  ]
  const wallAt = (rotation: number, altitude = 1) =>
    saved('wall', Pieces.roadWall, altitude, C, rotation)
  const landAt = (rotation: number) =>
    interlocksOf(rotation).flatMap((coords, index) =>
      column(`land${index}`, coords, 2),
    )

  it.each(ROTATIONS)('rotation %i: needs all 5 interlocks', (rotation) => {
    const pieces = [...landAt(rotation), wallAt(rotation)]
    const interlocks = interlocksOf(rotation)
    expect(amberOf(pieces)).toEqual([])

    for (const [index, coords] of interlocks.entries()) {
      const removed = without(pieces, `land${index}-2`)
      expect(amberOf(removed)).toEqual(['wall'])
      expect(reasonOf(removed, 'wall')).toEqual({
        code: 'missingRoadWallInterlocks',
        inventoryID: Pieces.roadWall,
        hexes: [{ ...coords, altitude: 2 }],
      })
    }
    expect(reasonOf([wallAt(rotation)], 'wall')).toEqual({
      code: 'missingRoadWallInterlocks',
      inventoryID: Pieces.roadWall,
      hexes: interlocks.map((coords) => ({ ...coords, altitude: 2 })),
    })
  })

  it.each(ROTATIONS)(
    'rotation %i: the interlocks are the row beside its footprint',
    (rotation) => {
      const footprint = getPieceTemplateCoords({
        clickedHex: C,
        rotation,
        template: piecesSoFar[Pieces.roadWall].template,
        isVsTile: false,
      }).map(({ q, r, s }) => ({ q: q + 0, r: r + 0, s: s + 0 }))
      expect(footprint).toEqual(
        [0, 1, 2, 3].map((steps) => toward(C, rotation, steps)),
      )
      const own = new Set(footprint.map(({ q, r }) => `${q}~${r}`))
      for (const { q, r } of interlocksOf(rotation)) {
        expect(own.has(`${q}~${r}`)).toBe(false)
      }
    },
  )

  it('one amber interlock makes it amber', () => {
    const pieces = without([...landAt(0), wallAt(0)], 'land3-1')
    expect(amberOf(pieces)).toEqual(['land3-2', 'wall'])
  })
})

describe('Ship Wall cascade', () => {
  const ship = saved('ship', Pieces.shipWall, 1)
  const interlocks = evaluateShipWallSupport(
    ship,
    {},
  ).missingInterfaceHexes.map((coords, index) => ({ coords, index }))
  const grounded = [
    ...interlocks.flatMap(({ coords, index }) =>
      column(`land${index}`, coords, 2),
    ),
    ship,
  ]

  it('an amber interlock tile makes it amber, and the land on its deck', () => {
    expect(interlocks).toHaveLength(4)
    const deck = getShipDeckHexes(ship).forward
    const pieces = [...grounded, saved('on-deck', 'g1', deck.altitude, deck)]
    expect(amberOf(pieces)).toEqual([])

    const floating = without(pieces, 'land1-1', 'land2-1')
    expect(amberOf(floating)).toEqual(['land1-2', 'land2-2', 'on-deck', 'ship'])
    const board = load(floating)
    const amber = new Set(getUnsupportedPieceUIDs(board))
    const wall = board.boardPieces.find(({ uid }) => uid === 'ship')
    if (!wall) throw new Error('Missing ship')
    // Every interlock tile is there, so the plain check still passes.
    expect(getPieceSupport(board, wall)).toEqual({ supported: true })
    expect(getUnsupportedReasonText(board, wall, amber)).toBe(
      'Ship Wall: 2/4 bottom and 0/4 deck interlocks connected; 3 needed at bottom and 3 at deck',
    )
  })

  it('settles before land on a deck that another Ship Wall interlocks with', () => {
    // `upper` interlocks at level 8 with a tile on the deck of `ship`, and
    // with three grounded columns. Removing a post under `ship` must reach it.
    const deck = getShipDeckHexes(ship).forward
    const level = deck.altitude + 1
    const origin = toward(deck, 1)
    const upper = saved('upper', Pieces.shipWall, deck.altitude, origin)
    const upperInterlocks = evaluateShipWallSupport(
      upper,
      {},
    ).missingInterfaceHexes
    expect(upperInterlocks[0]).toEqual({ q: deck.q, r: deck.r, s: deck.s })
    const pieces = [
      upper,
      ...grounded,
      saved('on-deck', 'g1', deck.altitude, deck),
      // Beside the ship's deck: the aft deck hex, then two free columns.
      saved(
        'aft',
        'g1',
        getShipDeckHexes(ship).aft.altitude,
        getShipDeckHexes(ship).aft,
      ),
      ...upperInterlocks
        .slice(2)
        .flatMap((coords, index) => column(`far${index}`, coords, level)),
    ]
    const before = amberOf(pieces)
    expect(before).not.toContain('upper')
    const after = amberOf(without(pieces, 'land0-1', 'land1-1'))
    expect(after).toEqual(expect.arrayContaining(['ship', 'on-deck', 'upper']))
  })
})

describe('the amber pass as a whole', () => {
  const mixed = [
    saved('floating', 'g1', 3, toward(C, 0)),
    saved('rope', Pieces.ropeLadder, 3, toward(C, 0), 5),
    saved('low', Pieces.ladder, 0, C),
    saved('high', Pieces.ladder, 2, C),
    ...column('west', toward(C, 3), 1),
    saved('held', Pieces.battlement, 0, toward(C, 3, 2), 0),
    saved('loose', Pieces.battlement, 0, toward(C, 3, 2), 3),
    saved('road', Pieces.roadWall, 0, toward(C, 4, 3), 0),
  ]

  it('does not depend on the order of boardPieces', () => {
    const expected = ['floating', 'high', 'loose', 'low', 'road', 'rope']
    const board = load(mixed)
    for (let shift = 0; shift < mixed.length; shift += 1) {
      const rotated = [...mixed.slice(shift), ...mixed.slice(0, shift)]
      for (const order of [rotated, [...rotated].reverse()]) {
        expect(amberOf(order)).toEqual(expected)
        // Same hexes, so only the pass itself can depend on the order.
        expect(
          getUnsupportedPieceUIDs({
            boardHexes: board.boardHexes,
            boardPieces: order,
          }).sort(),
        ).toEqual(expected)
      }
    }
  })

  it.each([
    Pieces.ropeLadder,
    Pieces.battlement,
    Pieces.ladder,
    Pieces.roadWall,
  ])('strict placement still accepts %s with nothing to hold it', (pieceID) => {
    const result = place({
      board: makeTable(),
      pieceID,
      at: C,
      altitude: 0,
      uid: 'loose',
    })
    expect(result.error).toBeUndefined()
    expect(getUnsupportedPieceUIDs(result.board)).toEqual(['loose'])
    const [piece] = result.board.boardPieces
    expect(getPieceSupport(result.board, piece)).toEqual({ supported: true })
  })

  it('a half-step rotation is amber, not a crash', () => {
    const board = load([])
    for (const id of [
      Pieces.ladder,
      Pieces.battlement,
      Pieces.ropeLadder,
      Pieces.roadWall,
    ]) {
      expect(
        getAttachedPieceSupport(board, saved('half', id, 0, C, 0.5)),
      ).toMatchObject({ reason: { code: 'invalidRotation', rotation: 0.5 } })
    }
  })
})
