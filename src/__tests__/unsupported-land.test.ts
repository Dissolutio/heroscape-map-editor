/**
 * UNSUPPORTED LAND (data/unsupportedPieces.ts, data/pieceSupport.ts)
 *
 * The derived amber set for solid and fluid land, with cascade
 * (docs/unsupported-pieces-design.md, owner decisions 2026-12-12):
 *
 * - Direct support is `getPieceSupport` at the saved coordinates, rotation
 *   and placement altitude. One supported hex is enough (Q1). Floating fluid
 *   over a gap is unsupported (Q2).
 * - Cascade (Q4): a hex counts only if it is the table or belongs to a piece
 *   that is itself supported. Another supported contact still holds a piece.
 * - Obstacles and vertical obstructions are evaluated in the same derived set.
 * - Old maps load as saved (Q13); anything placed today must not go amber.
 *
 * The set is derived: never saved, never in undo history.
 */
import { enqueueSnackbar } from 'notistack'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { buildPillarPortIndex } from '../data/laurAddonSupport'
import { getPieceSupport } from '../data/pieceSupport'
import { piecesSoFar } from '../data/pieces'
import { isPlacementBlocked, resolvePlacement } from '../data/placement'
import { isPortAddonPieceID } from '../data/portPieces'
import { computeConflictedPieceUIDs } from '../data/rebuildBoardState'
import { getPieceFootprintCells } from '../data/hexGrid/pieceCells'
import getPieceTemplateCoords from '../data/rotationTransforms'
import { buildShipDeckIndex, getShipDeckHexes } from '../data/shipDeck'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import { verticalSupportTemplates } from '../data/vertical-obstruction-templates'
import type { BoardHex, BoardPiece, CubeCoordinate, HexMap } from '../types'
import { Pieces } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { type Board, hexAt, makeTable, place, remove } from './helpers/board'

vi.mock('notistack', () => ({ enqueueSnackbar: vi.fn() }))

const table = makeTable()
const C = table.center

const hexMap: HexMap = {
  id: 'unsupported-land',
  name: 'Unsupported land',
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

const unsupportedOf = (board: Board) => getUnsupportedPieceUIDs(board)

/** Place strictly, failing the test on any placement error. */
function placeOk(...args: Parameters<typeof place>) {
  const result = place(...args)
  expect(result.error).toBeUndefined()
  return result.board
}

/** The highest hex at a column: what the pointer is on when clicking it. */
function topHexAt(board: Board, coords: CubeCoordinate): BoardHex {
  const column = Object.values(board.boardHexes).filter(
    (hex) => hex.q === coords.q && hex.r === coords.r,
  )
  return column.reduce((top, hex) => (hex.altitude > top.altitude ? hex : top))
}

/**
 * Click-place like the app: resolve the click on the top hex (smart
 * placement included), then place strictly at the resolved altitude.
 */
function clickPlace(board: Board, pieceID: string, uid: string): Board {
  const resolution = resolvePlacement(
    piecesSoFar[pieceID],
    topHexAt(board, C),
    0,
    board,
  )
  if (isPlacementBlocked(resolution)) {
    throw new Error(`${pieceID} blocked: ${resolution.blocked}`)
  }
  return placeOk({
    board,
    pieceID,
    at: resolution.coords,
    altitude: resolution.altitude,
    rotation: resolution.rotation,
    uid,
  })
}

describe('direct support', () => {
  it('a tile on the table is supported', () => {
    const board = placeOk({ board: table, pieceID: 'g1', at: C, altitude: 0 })
    expect(unsupportedOf(board)).toEqual([])
  })

  it('synthesizes infinite table support for pieces far from the origin', () => {
    const coords = { q: -30_000, r: 12_000, s: 18_000 }
    const piece = saved('far', 'g1', 0, coords)
    const infiniteMap = { ...hexMap, shape: 'infinite' as const }
    const board = {
      boardHexes: {},
      boardPieces: [piece],
      hexMap: infiniteMap,
    }

    expect(getPieceSupport(board, piece)).toEqual({ supported: true })
    expect(getUnsupportedPieceUIDs(board)).toEqual([])
  })

  it('a tile on solid is supported', () => {
    let board = placeOk({ board: table, pieceID: 'g1', at: C, altitude: 0 })
    board = placeOk({ board, pieceID: 'r1', at: C, altitude: 1 })
    expect(unsupportedOf(board)).toEqual([])
  })

  it('a tile on a ship deck is supported', () => {
    let board = placeOk({
      board: table,
      pieceID: Pieces.shipBow,
      at: C,
      altitude: 0,
      uid: 'bow',
    })
    const bow = board.boardPieces.find((piece) => piece.uid === 'bow')
    if (!bow) throw new Error('bow')
    const deck = getShipDeckHexes(bow).forward
    board = placeOk({
      board,
      pieceID: 'g1',
      at: deck,
      altitude: deck.altitude,
      uid: 'on-deck',
    })
    expect(unsupportedOf(board)).toEqual([])
  })

  it('a tile on the deck of an amber ship is amber', () => {
    // A lone Ship Wall has none of its interlocks, so it is amber, and so
    // is the land on its deck.
    let board = place({
      board: table,
      pieceID: Pieces.shipWall,
      at: C,
      altitude: 0,
      uid: 'wall',
      permissive: true,
    }).board
    const wall = board.boardPieces.find((piece) => piece.uid === 'wall')
    if (!wall) throw new Error('wall')
    const deck = getShipDeckHexes(wall).forward
    board = place({
      board,
      pieceID: 'g1',
      at: deck,
      altitude: deck.altitude,
      uid: 'on-deck',
      permissive: true,
    }).board
    expect(unsupportedOf(board)).toEqual(['wall', 'on-deck'])
  })

  it('half-level fluid on fluid is supported', () => {
    let board = placeOk({ board: table, pieceID: 'w1', at: C, altitude: 0 })
    board = placeOk({ board, pieceID: 'w1', at: C, altitude: 1 })
    expect(hexAt(board, C, 1.5)?.terrain).toBe('water')
    expect(unsupportedOf(board)).toEqual([])
  })

  it('a 3-hex tile with one hex on a supported tile and two over a gap is supported', () => {
    let board = placeOk({
      board: table,
      pieceID: 'g1',
      at: C,
      altitude: 0,
      uid: 'base',
    })
    board = placeOk({
      board,
      pieceID: 'g3',
      at: C,
      altitude: 1,
      uid: 'bridge',
    })
    const footprint = getPieceTemplateCoords({
      clickedHex: C,
      rotation: 0,
      template: piecesSoFar.g3.template,
      isVsTile: false,
    })
    expect(footprint.filter((coords) => hexAt(board, coords, 1)).length).toBe(1)
    expect(unsupportedOf(board)).toEqual([])
  })

  it('floating fluid over a gap is amber; fluid on an amber tile is amber', () => {
    const loaded = buildupJsonFileMap(
      [
        saved('bottom', 'w1', 0),
        // altitude 2: nothing there (the bottom's surface is at 1)
        saved('floating', 'w1', 2),
        // rests on the floating tile's surface at 3
        saved('on-floating', 'w1', 3),
      ],
      hexMap,
    )
    expect(hexAt(loaded, C, 2)).toBeUndefined()
    expect(unsupportedOf(loaded)).toEqual(['floating', 'on-floating'])
    expect(computeConflictedPieceUIDs(loaded.boardPieces)).toEqual([])
  })

  it('a wall walk on a castle wall is supported; one floating over a gap is amber', () => {
    let board = placeOk({
      board: table,
      pieceID: Pieces.castleWallStraight,
      at: C,
      altitude: 0,
      uid: 'wall',
    })
    const wallTop = topHexAt(board, C).altitude
    board = placeOk({
      board,
      pieceID: Pieces.wallWalk1,
      at: C,
      altitude: wallTop,
      uid: 'walk',
    })
    expect(unsupportedOf(board)).toEqual([])

    const floating = buildupJsonFileMap(
      [saved('walk', Pieces.wallWalk1, 3)],
      hexMap,
    )
    expect(unsupportedOf(floating)).toEqual(['walk'])
  })
})

describe('obstacles and vertical obstructions', () => {
  it('marks a floating obstacle and one resting on unsupported land', () => {
    const board = buildupJsonFileMap(
      [saved('floating', 'g1', 1), saved('tree', Pieces.tree10, 2)],
      hexMap,
    )

    expect(unsupportedOf(board)).toEqual(['floating', 'tree'])
  })

  it('uses the existing critical support template for Ruins 2', () => {
    const ruins = saved('ruins', Pieces.ruins2, 2)
    const floating = buildupJsonFileMap([ruins], hexMap)
    expect(unsupportedOf(floating)).toEqual(['ruins'])

    const template = piecesSoFar[Pieces.ruins2].template
    const footprint = getPieceTemplateCoords({
      clickedHex: C,
      rotation: 0,
      template,
      isVsTile: false,
    })
    const critical = footprint.filter(
      (_, index) => verticalSupportTemplates[Pieces.ruins2]?.[index],
    )
    const supported = buildupJsonFileMap(
      [
        ...critical.map((coords, index) =>
          saved(`support-${index}`, Pieces.grass1, 0, coords),
        ),
        saved('ruins', Pieces.ruins2, 1),
      ],
      hexMap,
    )
    expect(unsupportedOf(supported)).toEqual([])
  })

  it('settles Fortified Walls before land touching their top edge', () => {
    const wall = saved('wall', Pieces.fortifiedWall, 1, C)
    const edge = getPieceFootprintCells(wall).find(({ cell }) =>
      cell.startsWith('edge:'),
    )
    const topLandCoords = edge?.hexes.find(
      ({ q, r, s }) => q !== C.q || r !== C.r || s !== C.s,
    )
    if (!topLandCoords) throw new Error('test setup: missing wall neighbor')

    const unsupportedWall = buildupJsonFileMap(
      [wall, saved('top-land', Pieces.grass1, 8, topLandCoords)],
      hexMap,
    )
    expect(unsupportedOf(unsupportedWall)).toEqual(['wall', 'top-land'])

    const supportedWall = buildupJsonFileMap(
      [
        saved('ground', Pieces.grass1, 0, C),
        wall,
        saved('top-land', Pieces.grass1, 8, topLandCoords),
      ],
      hexMap,
    )
    expect(unsupportedOf(supportedWall)).toEqual([])

    expect(
      unsupportedOf({
        ...supportedWall,
        boardPieces: [...supportedWall.boardPieces].reverse(),
      }),
    ).toEqual([])
  })
})

describe('bottom-up order', () => {
  // getUnsupportedPieceUIDs settles land one altitude at a time. That is only
  // sound if land never owns a hex at or below its own placement altitude,
  // so that nothing at the same altitude can hold it up.
  const landIDs = Object.values(piecesSoFar)
    .filter(
      (piece) =>
        isSolidTerrainHex(piece.terrain) || isFluidTerrainHex(piece.terrain),
    )
    .map((piece) => piece.id)

  it.each(landIDs)('%s owns hexes only above its placement altitude', (id) => {
    const onTable = place({
      board: table,
      pieceID: id,
      at: C,
      altitude: 0,
      uid: 'onTable',
      permissive: true,
    })
    let onFluid = placeOk({ board: table, pieceID: 'w1', at: C, altitude: 0 })
    onFluid = placeOk({ board: onFluid, pieceID: 'w1', at: C, altitude: 1 })
    const settled = place({
      board: onFluid,
      pieceID: id,
      at: C,
      altitude: 1.5,
      uid: 'settled',
      permissive: true,
    })
    for (const [board, uid, altitude] of [
      [onTable.board, 'onTable', 0],
      [settled.board, 'settled', 1.5],
    ] as const) {
      const owned = Object.values(board.boardHexes).filter(
        (hex) => hex.boardPieceUID === uid,
      )
      expect(owned.length).toBeGreaterThan(0)
      for (const hex of owned) expect(hex.altitude).toBeGreaterThan(altitude)
    }
  })
})

describe('new stacks are never amber', () => {
  it.each([2, 3, 9])('a %i-high water stack', (count) => {
    let board: Board = table
    for (let index = 0; index < count; index += 1) {
      board = clickPlace(board, 'w1', `water-${index}`)
    }
    expect(board.boardPieces).toHaveLength(count)
    expect(unsupportedOf(board)).toEqual([])
  })

  it('a mixed water and grass stack', () => {
    let board: Board = table
    // Grass only goes on a half-level fluid cap or on grass: solid on a
    // whole-level fluid cap is refused.
    for (const [index, pieceID] of [
      'w1',
      'w1',
      'g1',
      'w1',
      'w1',
      'g1',
      'g1',
      'w1',
      'w1',
    ].entries()) {
      board = clickPlace(board, pieceID, `${pieceID}-${index}`)
    }
    expect(board.boardPieces).toHaveLength(9)
    expect(unsupportedOf(board)).toEqual([])
  })
})

describe('cascade', () => {
  const stackOf3 = () => {
    let board: Board = table
    for (const [index, uid] of ['bottom', 'middle', 'top'].entries()) {
      board = placeOk({ board, pieceID: 'g1', at: C, altitude: index, uid })
    }
    return board
  }

  it('deleting the bottom of a 3-high stack turns the two above amber', () => {
    const board = stackOf3()
    expect(unsupportedOf(board)).toEqual([])
    const removed = remove(board, 'bottom')
    expect(removed.error).toBeUndefined()
    expect(unsupportedOf(removed.board)).toEqual(['middle', 'top'])
    expect(computeConflictedPieceUIDs(removed.board.boardPieces)).toEqual([])
  })

  it('a tile resting on two tiles stays supported through the grounded one', () => {
    // `left` floats (altitude 1, nothing under it); `right` stands on a
    // base. A 3-hex tile at altitude 2 touches both.
    const footprint = getPieceTemplateCoords({
      clickedHex: C,
      rotation: 0,
      template: piecesSoFar.g3.template,
      isVsTile: false,
    })
    const [leftAt, rightAt] = footprint
    const loaded = buildupJsonFileMap(
      [
        saved('right-base', 'g1', 0, rightAt),
        saved('left', 'g1', 1, leftAt),
        saved('right', 'g1', 1, rightAt),
        saved('over-both', 'g3', 2, C),
      ],
      hexMap,
    )
    expect(unsupportedOf(loaded)).toEqual(['left'])

    const withoutRight = buildupJsonFileMap(
      loaded.boardPieces.filter((piece) => piece.uid !== 'right'),
      hexMap,
    )
    expect(unsupportedOf(withoutRight)).toEqual(['left', 'over-both'])
  })

  it('the same board in another boardPieces order gives the same set', () => {
    const footprint = getPieceTemplateCoords({
      clickedHex: C,
      rotation: 0,
      template: piecesSoFar.g3.template,
      isVsTile: false,
    })
    const pieces = [
      saved('base', 'g1', 0, footprint[2]),
      saved('floating', 'g1', 1, footprint[0]),
      saved('on-base', 'g1', 1, footprint[2]),
      saved('over', 'g3', 2, C),
      saved('water-gap', 'w1', 4, footprint[1]),
      saved('on-water-gap', 'g1', 5, footprint[1]),
    ]
    const orders = [
      pieces,
      [...pieces].reverse(),
      [pieces[3], pieces[5], pieces[0], pieces[4], pieces[2], pieces[1]],
    ]
    const sets = orders.map((order) =>
      unsupportedOf(buildupJsonFileMap(order, hexMap)).sort(),
    )
    expect(sets[0]).toEqual(['floating', 'on-water-gap', 'water-gap'])
    expect(sets[1]).toEqual(sets[0])
    expect(sets[2]).toEqual(sets[0])
  })

  it.fails('KNOWN GAP: a supporter whose surface another piece overwrote still holds the tile above', () => {
    // boardHexes keeps one owner per cell. Here grass `A` and water `B` both
    // sit on the table in the same hex (they conflict). B is replayed last
    // and owns the hex at altitude 1, a whole-level fluid cap, which cannot
    // hold solid land. `C`, grass at altitude 1, also rests on A's grass
    // surface, but that contact is invisible in boardHexes, so C goes amber
    // (and is not conflicted).
    //
    // Fix: a multi-owner contribution index for support
    // (docs/unsupported-pieces-design.md, section 2). Assumption: when two
    // conflicting pieces share a surface, either can hold the piece above.
    let board = placeOk({
      board: table,
      pieceID: 'g1',
      at: C,
      altitude: 0,
      uid: 'A',
    })
    board = place({
      board,
      pieceID: 'w1',
      at: C,
      altitude: 0,
      uid: 'B',
      permissive: true,
    }).board
    board = place({
      board,
      pieceID: 'g1',
      at: C,
      altitude: 1,
      uid: 'C',
      permissive: true,
    }).board
    expect(hexAt(board, C, 1)?.boardPieceUID).toBe('B')
    expect(computeConflictedPieceUIDs(board.boardPieces)).not.toContain('C')
    expect(unsupportedOf(board)).not.toContain('C')
  })
})

describe('port add-ons and Ship Walls', () => {
  /** The pre-cascade derivation, kept here as the reference. */
  const previousSet = (board: Board) =>
    board.boardPieces
      .filter(
        (piece) =>
          isPortAddonPieceID(piece.inventoryID) ||
          piece.inventoryID === Pieces.shipWall,
      )
      .filter((piece) => !getPieceSupport(board, piece).supported)
      .map(({ uid }) => uid)

  it('produce the same set as before', () => {
    let board = placeOk({
      board: table,
      pieceID: 'g1',
      at: C,
      altitude: 0,
      uid: 'grass',
    })
    board = place({
      board,
      pieceID: Pieces.shipWall,
      at: { q: C.q - 4, r: C.r, s: C.s + 4 },
      altitude: 0,
      uid: 'lone-wall',
      permissive: true,
    }).board
    board = place({
      board,
      pieceID: 'lws',
      at: { q: C.q + 3, r: C.r - 3, s: C.s },
      altitude: 0,
      uid: 'lone-addon',
      permissive: true,
    }).board
    const families = new Set(previousSet(board))
    expect([...families].sort()).toEqual(['lone-addon', 'lone-wall'])
    expect(
      unsupportedOf(board).filter((uid) =>
        ['lone-addon', 'lone-wall'].includes(uid),
      ),
    ).toEqual(previousSet(board))
  })

  it('accept prebuilt indexes without changing the result', () => {
    const board = place({
      board: table,
      pieceID: 'lws',
      at: C,
      altitude: 0,
      uid: 'addon',
      permissive: true,
    }).board
    const addon = board.boardPieces[0]
    expect(
      getPieceSupport(board, addon, {
        pillarPortIndex: buildPillarPortIndex(board.boardPieces),
        shipDeckIndex: buildShipDeckIndex(board.boardPieces),
      }),
    ).toEqual(getPieceSupport(board, addon))
  })
})

describe('getPieceSupport without a provider check is unchanged', () => {
  it('ignores the cascade when no provider is given', () => {
    const loaded = buildupJsonFileMap(
      [saved('floating', 'g1', 1), saved('on-floating', 'g1', 2)],
      hexMap,
    )
    const onFloating = loaded.boardPieces[1]
    expect(getPieceSupport(loaded, onFloating).supported).toBe(true)
    expect(
      getPieceSupport(loaded, onFloating, {
        isSupportedProvider: (uid) => uid !== 'floating',
      }).supported,
    ).toBe(false)
  })
})

describe('store: delete and undo', () => {
  let store: typeof import('../store/store').default
  let undoWithSelectionRestore: () => void
  let redoWithSelectionRestore: () => void

  beforeEach(async () => {
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    })
    vi.resetModules()
    ;({ default: store } = await import('../store/store'))
    ;({ undoWithSelectionRestore, redoWithSelectionRestore } = await import(
      '../utils/undoWithSelectionRestore'
    ))
    const temporal = store.temporal.getState()
    temporal.pause()
    store.getState().loadMap(buildupJsonFileMap([], hexMap), {
      holdAutosave: true,
    })
    temporal.clear()
    temporal.resume()
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('flags both tiles above a deleted base, and undo clears both', () => {
    for (const altitude of [0, 1, 2]) {
      expect(
        store.getState().paintTile({
          piece: piecesSoFar.g1,
          clickedHexCoords: C,
          altitude,
          rotation: 0,
        }),
      ).toBeUndefined()
    }
    const [bottom, middle, top] = store.getState().boardPieces
    expect(store.getState().unsupportedPieceUIDs).toEqual([])

    store.getState().unpaintTile(bottom.uid)
    expect(store.getState().unsupportedPieceUIDs).toEqual([middle.uid, top.uid])
    expect(store.getState().conflictedPieceUIDs).toEqual([])

    undoWithSelectionRestore()
    expect(store.getState().unsupportedPieceUIDs).toEqual([])
    redoWithSelectionRestore()
    expect(store.getState().unsupportedPieceUIDs).toEqual([middle.uid, top.uid])
    expect(enqueueSnackbar).not.toHaveBeenCalled()
  })

  it('moving the base away and back updates the set', () => {
    for (const altitude of [0, 1]) {
      store.getState().paintTile({
        piece: piecesSoFar.g1,
        clickedHexCoords: C,
        altitude,
        rotation: 0,
      })
    }
    const [bottom, upper] = store.getState().boardPieces
    const away = { q: C.q + 3, r: C.r, s: C.s - 3 }
    store.getState().movePiece({
      uid: bottom.uid,
      newPieceCoords: away,
      newAltitude: 0,
    })
    expect(store.getState().unsupportedPieceUIDs).toEqual([upper.uid])
    undoWithSelectionRestore()
    expect(store.getState().unsupportedPieceUIDs).toEqual([])
  })

  it('keeps floating obstacles in the store-derived unsupported set', () => {
    const board = buildupJsonFileMap(
      [saved('floating', 'g1', 1), saved('tree', Pieces.tree10, 2)],
      hexMap,
    )
    store.getState().loadMap(board, { holdAutosave: true })

    expect(store.getState().unsupportedPieceUIDs).toEqual(['floating', 'tree'])
  })

  it('updates land support when its Fortified Wall is removed and restored', () => {
    const neighbor = getPieceTemplateCoords({
      clickedHex: C,
      rotation: 0,
      template: piecesSoFar[Pieces.fortifiedWall].template,
      isVsTile: false,
    }).find(({ q, r, s }) => q !== C.q || r !== C.r || s !== C.s)
    if (!neighbor) throw new Error('test setup: missing wall neighbor')
    const board = buildupJsonFileMap(
      [
        saved('ground', Pieces.grass1, 0, C),
        saved('wall', Pieces.fortifiedWall, 1, C),
        saved('top-land', Pieces.grass1, 8, neighbor),
      ],
      hexMap,
    )
    store.getState().loadMap(board, { holdAutosave: true })
    expect(store.getState().unsupportedPieceUIDs).toEqual([])

    store.getState().unpaintTile('wall')
    expect(store.getState().unsupportedPieceUIDs).toEqual(['top-land'])
    undoWithSelectionRestore()
    expect(store.getState().unsupportedPieceUIDs).toEqual([])
  })

  it('updates land support when its Fortified Wall moves or rotates away and back', () => {
    const wallTopHexes = (rotation: number) =>
      getPieceFootprintCells(
        saved('wall', Pieces.fortifiedWall, 1, C, rotation),
      )
        .filter(({ cell, top }) => cell.startsWith('edge:') && top === 8)
        .flatMap(({ hexes }) => hexes)
    const initialTopHexes = wallTopHexes(0)
    const keyOf = ({ q, r, s }: CubeCoordinate) => `${q},${r},${s}`
    const rotationAway = [1, 2, 3, 4, 5].find((rotation) => {
      const rotatedKeys = new Set(wallTopHexes(rotation).map(keyOf))
      return initialTopHexes.some(
        (coords) =>
          keyOf(coords) !== keyOf(C) && !rotatedKeys.has(keyOf(coords)),
      )
    })
    if (rotationAway === undefined) {
      throw new Error('test setup: no rotation removes a wall-top contact')
    }
    const rotatedKeys = new Set(wallTopHexes(rotationAway).map(keyOf))
    const topLandCoords = initialTopHexes.find(
      (coords) => keyOf(coords) !== keyOf(C) && !rotatedKeys.has(keyOf(coords)),
    )
    if (!topLandCoords) throw new Error('test setup: missing wall-top land hex')

    const away = { q: C.q + 8, r: C.r, s: C.s - 8 }
    const expandedMap = { ...hexMap, width: 31, length: 31 }
    const board = buildupJsonFileMap(
      [
        saved('ground', Pieces.grass1, 0, C),
        saved('away-ground', Pieces.grass1, 0, away),
        saved('wall', Pieces.fortifiedWall, 1, C),
        saved('top-land', Pieces.grass1, 8, topLandCoords),
      ],
      expandedMap,
    )
    store.getState().loadMap(board, { holdAutosave: true })
    expect(store.getState().unsupportedPieceUIDs).toEqual([])

    store.getState().movePiece({ uid: 'wall', newPieceCoords: away })
    expect(store.getState().unsupportedPieceUIDs).toEqual(['top-land'])
    store.getState().movePiece({ uid: 'wall', newPieceCoords: C })
    expect(store.getState().unsupportedPieceUIDs).toEqual([])

    store.getState().movePiece({
      uid: 'wall',
      newPieceCoords: C,
      newRotation: rotationAway,
    })
    expect(store.getState().unsupportedPieceUIDs).toEqual(['top-land'])
    store.getState().movePiece({
      uid: 'wall',
      newPieceCoords: C,
      newRotation: 0,
    })
    expect(store.getState().unsupportedPieceUIDs).toEqual([])
  })
})
