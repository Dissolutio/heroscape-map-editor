import { replayWithConflictContacts as rebuildBoardStateFromPieces } from './helpers/replayWithConflictContacts'
/**
 * DUPLICATE PIECES: an identical piece exactly on top of another
 *
 * The owner's Ladder template map had 5 identical ladders in one spot (same
 * hex, altitude and rotation), made in the app. The cases below cover the
 * placement and movement paths that must refuse such a copy.
 *
 * The plain tests beside them check the setups: without them, a regression
 * would also pass on a broken setup.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { decideDrop, evaluateDragTarget } from '../data/dragMove'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import type { BoardHex, BoardPiece, CubeCoordinate } from '../types'
import { Pieces } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { getDroppedPiecesWarning } from '../utils/map-utils'
import {
  type Board,
  hexAt,
  makeTable,
  place,
  withGrassFloor,
} from './helpers/board'
import { clickWithPen } from './helpers/clickHandler'

vi.mock('notistack', () => ({
  closeSnackbar: vi.fn(),
  enqueueSnackbar: vi.fn(),
}))
vi.mock('../hooks/useMiddleClickPickPenMode.tsx', () => ({
  useMiddleClickPickPenMode: () => undefined,
}))
vi.mock('../world/maphex/instance/EmptyHex.tsx', async () => ({
  default: (await import('./helpers/handlerCapture')).CaptureHandler,
}))
vi.mock('../world/MapBoardPiece3D.tsx', () => ({ MapBoardPiece3D: () => null }))
vi.mock('../world/OperationPiecePreviews.tsx', () => ({
  OperationPiecePreviews: () => null,
}))
vi.mock('../world/PiecePreview.tsx', () => ({ default: () => null }))
vi.mock('../world/TableSurfaceMesh.tsx', () => ({
  TableSurfaceMesh: () => null,
}))
vi.mock('../world/maphex/MapHex3D.tsx', () => ({ MapHex3D: () => null }))
vi.mock('../world/maphex/instance/FluidCap.tsx', () => ({
  default: () => null,
}))
vi.mock('../world/maphex/instance/SolidCaps.tsx', () => ({
  default: () => null,
}))
vi.mock('../world/models/LandSubterrainInstanced.tsx', () => ({
  default: () => null,
  getLandSubterrainInstanceData: () => [],
}))

beforeEach(() => {
  useBoundStore.setState((state) => ({
    terrainConstraintSource: 'none',
    customConstraintInventoryFileName: '',
    customConstraintInventory: {},
    hexMap: { ...state.hexMap, setsUsed: [] },
  }))
})

const spotOf = ({
  inventoryID,
  altitude,
  rotation,
  pieceCoords: { q, r },
}: BoardPiece) => `${inventoryID} ${q},${r} a${altitude} r${rotation}`

/** Pieces that share everything but their uid with an earlier piece. */
const extraCopies = (boardPieces: BoardPiece[]) =>
  boardPieces.length - new Set(boardPieces.map(spotOf)).size

const table = makeTable(9)
const C = table.center
const tableHex = hexAt(table, C, 0) as BoardHex
const glyphBoard = withGrassFloor(table)
const glyphHex = hexAt(glyphBoard, C, 1)
if (!glyphHex) throw new Error('test setup: glyph support is missing')

const clickArgsFor = (pieceID: string) =>
  pieceID === Pieces.glyphPower
    ? { board: glyphBoard, hex: glyphHex }
    : { board: table, hex: tableHex }

/** Clicks the same hex again and again, like a still pointer does. */
function clickTimes(
  times: number,
  pieceID: string,
  {
    board = table,
    hex = tableHex,
    rotation = 0,
  }: { board?: Board; hex?: BoardHex; rotation?: number } = {},
) {
  let current: Board = board
  for (let click = 0; click < times; click += 1) {
    current = clickWithPen({ board: current, pieceID, hex, rotation }).board
  }
  return current.boardPieces.slice(board.boardPieces.length)
}

/**
 * The hex under these pieces stays clickable around the model: table hexes
 * and covered caps are still drawn, and hand over the same hex every time.
 */
describe('clicking again beside a piece, on the hex it stands on', () => {
  const PIECES: [id: string, rotation: number][] = [
    [Pieces.ladder, 5],
    [Pieces.ropeLadder, 0],
    [Pieces.battlement, 0],
    [Pieces.roadWall, 0],
    [Pieces.glyphPower, 0],
    [Pieces.tree10, 0],
  ]

  it.each(PIECES)('%s: the first click places one', (id, rotation) => {
    const placed = clickTimes(1, id, { ...clickArgsFor(id), rotation })
    expect(placed.map(({ inventoryID }) => inventoryID)).toEqual([id])
  })

  it.each(PIECES)(
    '%s: the second click does not add an identical piece',
    (id, rotation) => {
      expect(
        extraCopies(clickTimes(2, id, { ...clickArgsFor(id), rotation })),
      ).toBe(0)
    },
  )

  it('the owner map: 5 clicks leave one ladder at altitude 0, rotation 5', () => {
    const placed = clickTimes(5, Pieces.ladder, { rotation: 5 })
    expect(new Set(placed.map(spotOf)).size).toBe(1)
    expect(placed).toHaveLength(1)
    expect(placed[0]).toMatchObject({ altitude: 0, rotation: 5 })
  })

  it('a start zone is the one piece that refuses a copy', () => {
    const [startZone] = Object.values(piecesSoFar).filter(
      ({ terrain }) => terrain === 'startZone',
    )
    expect(clickTimes(2, startZone.id)).toHaveLength(1)
  })
})

describe('clicking the lower piece of a stack again', () => {
  /** What Ladder.tsx and LaurPillar.tsx hand the click handler. */
  const modelHex = (piece: BoardPiece) =>
    ({
      ...piece.pieceCoords,
      boardPieceUID: piece.uid,
      altitude: piece.altitude + 1,
      inventoryID: piece.inventoryID,
      pieceID: '',
      pieceRotation: piece.rotation,
    }) as BoardHex
  const onLower = (id: string, times: number) => {
    const { board } = place({
      board: table,
      pieceID: id,
      at: C,
      altitude: 0,
      uid: 'lower',
    })
    return clickTimes(times, id, { board, hex: modelHex(board.boardPieces[0]) })
  }
  const STACKS = [Pieces.ladder, Pieces.laurWallPillarStackable]

  it.each(STACKS)('%s: the first click stacks one', (id) => {
    const placed = onLower(id, 1)
    expect(placed).toHaveLength(1)
    expect(placed[0].altitude).toBeGreaterThan(0)
  })

  it.each(STACKS)(
    '%s: the second click does not add an identical piece on top',
    (id) => {
      expect(extraCopies(onLower(id, 2))).toBe(0)
    },
  )
})

describe('clicking the hex under a hidden 1-hex tile', () => {
  // Below the tile's level the tile is not drawn, so the hex under it is.
  it('the first click places one', () => {
    expect(clickTimes(1, Pieces.grass1)).toHaveLength(1)
  })

  it('the second click does not add an identical tile', () => {
    expect(extraCopies(clickTimes(2, Pieces.grass1))).toBe(0)
  })

  it('a 2-hex tile goes on top instead (smart altitude)', () => {
    const placed = clickTimes(2, Pieces.grass2)
    expect(placed.map(({ altitude }) => altitude)).toEqual([0, 1])
  })
})

describe('moving a piece onto an identical one', () => {
  const EAST = hexUtilsAdd(C, HEX_DIRECTIONS[0])
  const PIECES = [
    Pieces.grass1,
    Pieces.ladder,
    Pieces.battlement,
    Pieces.roadWall,
    Pieces.glyphPower,
    Pieces.tree10,
  ]
  const pair = (id: string, at: CubeCoordinate, altitude: number) => {
    const first = place({
      board: withGrassFloor(table),
      pieceID: id,
      at: C,
      altitude: 1,
      uid: 'still',
      permissive: true,
    }).board
    return place({
      board: first,
      pieceID: id,
      at,
      altitude,
      uid: 'moving',
      permissive: true,
    }).board
  }
  const load = ({ boardHexes, boardPieces }: Board) => {
    useBoundStore.setState({
      ...structuredClone({ boardHexes, boardPieces }),
      conflictedPieceUIDs: [],
      selectedPieceIDs: [],
    })
    useBoundStore.setState({ selectedPieceIDs: ['moving'] })
    useBoundStore.temporal.getState().clear()
  }
  const copiesNow = () => extraCopies(useBoundStore.getState().boardPieces)

  /** The arrow and altitude buttons of the selection panel. */
  const withButtons = (id: string, at: CubeCoordinate, altitude: number) => {
    load(pair(id, at, altitude))
    const before = copiesNow()
    const beforePieces = structuredClone(useBoundStore.getState().boardPieces)
    const beforeHistory = useBoundStore.temporal.getState().pastStates.length
    useBoundStore.getState().movePieces({
      moves: [{ uid: 'moving', newPieceCoords: C, newAltitude: 1 }],
    })
    return {
      before,
      after: copiesNow(),
      beforePieces,
      afterPieces: useBoundStore.getState().boardPieces,
      beforeSelection: ['moving'],
      afterSelection: useBoundStore.getState().selectedPieceIDs,
      beforeHistory,
      afterHistory: useBoundStore.temporal.getState().pastStates.length,
    }
  }

  it.each(PIECES)('%s: not identical before the move', (id) => {
    expect(withButtons(id, EAST, 1).before).toBe(0)
    expect(withButtons(id, C, 3).before).toBe(0)
  })

  it.each(PIECES)(
    '%s: the arrow buttons do not move it onto its copy',
    (id) => {
      expect(withButtons(id, EAST, 1).after).toBe(0)
    },
  )

  it.each(PIECES)(
    '%s: the altitude buttons do not move it onto its copy',
    (id) => {
      expect(withButtons(id, C, 3).after).toBe(0)
    },
  )

  it.each(PIECES)(
    '%s: a refused move preserves the pieces, selection, and undo history',
    (id) => {
      const result = withButtons(id, EAST, 1)
      expect(result.afterPieces).toEqual(result.beforePieces)
      expect(result.afterSelection).toEqual(result.beforeSelection)
      expect(result.afterHistory).toBe(result.beforeHistory)
    },
  )

  /** Drops it with the pointer on the hex the other one stands on. */
  const withDrag = (id: string) => {
    const board = pair(id, EAST, 1)
    load(board)
    const moving = board.boardPieces.find(({ uid }) => uid === 'moving')
    const hex = hexAt(board, C, 1)
    if (!moving || !hex) throw new Error('test setup: nothing to drag')
    const target = evaluateDragTarget(board, piecesSoFar[id], moving, hex, {
      q: 0,
      r: 0,
      s: 0,
    })
    const decision = decideDrop('moving', target)
    if (decision.type === 'move') {
      const { uid, newPieceCoords, newAltitude, newRotation } = decision
      useBoundStore.getState().movePieces({
        moves: [{ uid, newPieceCoords, newAltitude, newRotation }],
      })
    }
    return { type: decision.type, after: copiesNow() }
  }
  const DRAGGED = [Pieces.ladder, Pieces.glyphPower, Pieces.tree10]

  it.each(DRAGGED)(
    '%s: a drop beside the model is cancelled at its copy',
    (id) => {
      expect(withDrag(id)).toEqual({ type: 'cancel', after: 0 })
    },
  )
})

describe('strict placement', () => {
  const twice = (id: string, board: Board = table, altitude = 0) => {
    const args = { pieceID: id, at: C, altitude }
    const first = place({ board, ...args })
    const second = place({ board: first.board, ...args })
    return { first: first.error, second: second.error }
  }
  const REFUSED = [
    Pieces.grass1,
    Pieces.ladder,
    Pieces.glyphPower,
    Pieces.tree10,
  ]
  const ACCEPTED = [
    Pieces.battlement,
    Pieces.roadWall,
    Pieces.ropeLadder,
    Pieces.voidMat,
    Pieces.voidMarker,
  ]

  it.each(REFUSED)('%s: refuses an identical piece', (id) => {
    const { first, second } = twice(id, withGrassFloor(table), 1)
    expect(first).toBeUndefined()
    expect(second).toBeDefined()
  })

  it.each(ACCEPTED)('%s: accepts the first one', (id) => {
    expect(twice(id).first).toBeUndefined()
  })

  it.each(ACCEPTED)('%s: refuses an identical piece', (id) => {
    expect(twice(id).second).toBeDefined()
  })
})

describe('non-identical pieces remain placeable', () => {
  it('a battlement with a different rotation uses a different edge', () => {
    const first = place({
      board: withGrassFloor(table),
      pieceID: Pieces.battlement,
      at: C,
      altitude: 1,
      rotation: 0,
    })
    const second = place({
      board: first.board,
      pieceID: Pieces.battlement,
      at: C,
      altitude: 1,
      rotation: 1,
    })

    expect(first.error).toBeUndefined()
    expect(second.error).toBeUndefined()
    expect(second.board.boardPieces).toHaveLength(
      first.board.boardPieces.length + 1,
    )
  })

  it('a glyph can still be placed on a tile', () => {
    const tile = place({
      board: table,
      pieceID: Pieces.grass1,
      at: C,
      altitude: 0,
    })
    const glyph = place({
      board: tile.board,
      pieceID: Pieces.glyphPower,
      at: C,
      altitude: 1,
    })

    expect(tile.error).toBeUndefined()
    expect(glyph.error).toBeUndefined()
    expect(glyph.board.boardPieces).toHaveLength(2)
  })
})

describe('loading duplicate pieces', () => {
  const hexMap = {
    id: 'duplicate-load',
    name: 'Duplicate load',
    author: '',
    version: 1,
    shape: 'rectangle' as const,
    width: 9,
    length: 9,
  }

  it('keeps the first duplicate, drops it once, and counts the warning', () => {
    const pieces: BoardPiece[] = [
      {
        uid: 'first',
        inventoryID: Pieces.grass1,
        altitude: 0,
        rotation: 0,
        pieceCoords: C,
      },
      {
        uid: 'duplicate',
        inventoryID: Pieces.grass1,
        altitude: 0,
        rotation: 0,
        pieceCoords: C,
      },
      {
        uid: 'other-rotation',
        inventoryID: Pieces.grass1,
        altitude: 0,
        rotation: 1,
        pieceCoords: hexUtilsAdd(C, HEX_DIRECTIONS[0]),
      },
      {
        uid: 'ladder',
        inventoryID: Pieces.ladder,
        altitude: 0,
        rotation: 5,
        pieceCoords: C,
      },
    ]
    const loaded = buildupJsonFileMap(pieces, hexMap)
    const loadedUIDs = loaded.boardPieces.map(({ uid }) => uid)

    expect(loadedUIDs).toContain('first')
    expect(loadedUIDs).not.toContain('duplicate')
    expect(loadedUIDs).toContain('other-rotation')
    expect(loadedUIDs).toContain('ladder')
    expect(loaded.droppedPieces).toEqual([
      {
        uid: 'duplicate',
        inventoryID: Pieces.grass1,
        reason: 'duplicate',
      },
    ])
    expect(getDroppedPiecesWarning(loaded.droppedPieces)).toBe(
      'Removed 1 duplicate piece stacked on top of others.',
    )
  })

  it('drops a Void Mat whose rotated footprint matches the first', () => {
    const pieces: BoardPiece[] = [
      {
        uid: 'first',
        inventoryID: Pieces.voidMat,
        altitude: 0,
        rotation: 0,
        pieceCoords: C,
      },
      {
        uid: 'rotated',
        inventoryID: Pieces.voidMat,
        altitude: 0,
        rotation: 3,
        pieceCoords: hexUtilsAdd(C, { q: -1, r: 4, s: -3 }),
      },
    ]
    const loaded = buildupJsonFileMap(pieces, hexMap)

    expect(loaded.boardPieces.map(({ uid }) => uid)).toEqual(['first'])
    expect(loaded.droppedPieces).toEqual([
      {
        uid: 'rotated',
        inventoryID: Pieces.voidMat,
        reason: 'duplicate',
      },
    ])
  })
})

describe('duplicate conflicts', () => {
  it.each([
    Pieces.battlement,
    Pieces.roadWall,
    Pieces.voidMat,
    Pieces.voidMarker,
  ])('%s marks both exact copies as conflicted', (inventoryID) => {
    const duplicate = {
      inventoryID,
      pieceCoords: C,
      altitude: 0,
      rotation: 0,
    }
    const rebuilt = rebuildBoardStateFromPieces([
      { ...duplicate, uid: 'first' },
      { ...duplicate, uid: 'second' },
    ])

    expect(rebuilt.conflictedPieceUIDs).toEqual(
      expect.arrayContaining(['first', 'second']),
    )
  })
})
