/**
 * DUPLICATE PIECES: an identical piece exactly on top of another
 *
 * The owner's Ladder template map had 5 identical ladders in one spot (same
 * hex, altitude and rotation), made in the app. Each KNOWN GAP below is one
 * way to make such a copy. Placement is permissive and never compares the new
 * piece with what is there, except for start zones.
 *
 * The plain tests beside them check the setups: without them, a KNOWN GAP
 * would also pass on a broken setup.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { decideDrop, evaluateDragTarget } from '../data/dragMove'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import type { BoardHex, BoardPiece, CubeCoordinate } from '../types'
import { Pieces } from '../types'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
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
    const placed = clickTimes(1, id, { rotation })
    expect(placed.map(({ inventoryID }) => inventoryID)).toEqual([id])
  })

  it.fails.each(PIECES)(
    'KNOWN GAP: %s: the second click adds an identical piece',
    (id, rotation) => {
      expect(extraCopies(clickTimes(2, id, { rotation }))).toBe(0)
    },
  )

  it('the owner map: 5 clicks make 5 ladders at altitude 0, rotation 5', () => {
    const placed = clickTimes(5, Pieces.ladder, { rotation: 5 })
    expect(new Set(placed.map(spotOf)).size).toBe(1)
    expect(placed).toHaveLength(5)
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

  it.fails.each(STACKS)(
    'KNOWN GAP: %s: the second click adds an identical piece on top',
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

  it.fails('KNOWN GAP: the second click adds an identical tile', () => {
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
  const load = ({ boardHexes, boardPieces }: Board) =>
    useBoundStore.setState({
      ...structuredClone({ boardHexes, boardPieces }),
      conflictedPieceUIDs: [],
      selectedPieceIDs: [],
    })
  const copiesNow = () => extraCopies(useBoundStore.getState().boardPieces)

  /** The arrow and altitude buttons of the selection panel. */
  const withButtons = (id: string, at: CubeCoordinate, altitude: number) => {
    load(pair(id, at, altitude))
    const before = copiesNow()
    useBoundStore.getState().movePieces({
      moves: [{ uid: 'moving', newPieceCoords: C, newAltitude: 1 }],
    })
    return { before, after: copiesNow() }
  }

  it.each(PIECES)('%s: not identical before the move', (id) => {
    expect(withButtons(id, EAST, 1).before).toBe(0)
    expect(withButtons(id, C, 3).before).toBe(0)
  })

  it.fails.each(PIECES)(
    'KNOWN GAP: %s: the arrow buttons move it onto its copy',
    (id) => {
      expect(withButtons(id, EAST, 1).after).toBe(0)
    },
  )

  it.fails.each(PIECES)(
    'KNOWN GAP: %s: the altitude buttons move it onto its copy',
    (id) => {
      expect(withButtons(id, C, 3).after).toBe(0)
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

  it.each(DRAGGED)('%s: the drop is accepted', (id) => {
    expect(withDrag(id).type).toBe('move')
  })

  it.fails.each(DRAGGED)(
    'KNOWN GAP: %s: a drop beside the model lands on its copy',
    (id) => {
      expect(withDrag(id).after).toBe(0)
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

  it.fails.each(ACCEPTED)('KNOWN GAP: %s: accepts an identical piece', (id) => {
    expect(twice(id).second).toBeDefined()
  })
})
