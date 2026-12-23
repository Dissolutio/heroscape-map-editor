import { replayWithConflictContacts as rebuildBoardStateFromPieces } from './helpers/replayWithConflictContacts'
/**
 * REPLAY AND CONFLICTS (data/rebuildBoardState.ts)
 *
 * boardHexes is derived state. On load, and again after every paint, move,
 * convert and delete, the app recomputes which pieces are "in conflict" by
 * replaying boardPieces in array order onto an empty board with permissive
 * placement. A conflict is exactly "two pieces claimed the same hex": the
 * later piece takes the hex and both pieces are reported.
 *
 * That is a deliberately narrow definition, and the tests below pin what it
 * does and does not catch. The agent notes already say collision mapping is
 * incomplete; this is where that boundary is.
 */
import { describe, expect, it } from 'vitest'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import type { BoardPiece } from '../types'
import { type Board, hexAt, makeTable, place, remove } from './helpers/board'

const table = makeTable()
const C = table.center
const east = { q: C.q + 1, r: C.r, s: C.s - 1 }

const bp = (
  uid: string,
  inventoryID: string,
  at = C,
  altitude = 0,
  rotation = 0,
): BoardPiece => ({ uid, inventoryID, altitude, rotation, pieceCoords: at })

const sorted = (xs: string[]) => [...xs].sort()

describe('rebuildBoardStateFromPieces', () => {
  it('a map with no overlaps replays to exactly what placing the pieces one at a time gives', () => {
    let board: Board = table
    board = place({
      board,
      pieceID: 'g1',
      at: C,
      altitude: 0,
      uid: 'floor',
    }).board
    board = place({
      board,
      pieceID: 'g1',
      at: C,
      altitude: 1,
      uid: 'upper',
    }).board
    board = place({
      board,
      pieceID: 'r1',
      at: east,
      altitude: 0,
      uid: 'neighbor',
    }).board

    const replayed = rebuildBoardStateFromPieces(board.boardPieces)
    expect(replayed.conflictedPieceUIDs).toEqual([])
    expect(replayed.boardPieces.map((p) => p.uid)).toEqual([
      'floor',
      'upper',
      'neighbor',
    ])
    expect(replayed.boardHexes).toEqual(
      // the replay starts from nothing, so compare only the hexes that exist
      // after placement (the empty table hexes are not part of a replay)
      Object.fromEntries(
        Object.entries(board.boardHexes).filter(
          ([, hex]) => hex.terrain !== 'empty',
        ),
      ),
    )
  })

  it('overlapping pieces: BOTH the piece that lost the hex and the one that took it are reported', () => {
    const { conflictedPieceUIDs } = rebuildBoardStateFromPieces([
      bp('first', 'g1'),
      bp('second', 'r1'),
    ])
    expect(sorted(conflictedPieceUIDs)).toEqual(['first', 'second'])
  })

  it('a piece that overlaps nothing is never reported', () => {
    const { conflictedPieceUIDs } = rebuildBoardStateFromPieces([
      bp('a', 'g1'),
      bp('b', 'g1', east),
      bp('c', 'g1', C, 1),
    ])
    expect(conflictedPieceUIDs).toEqual([])
  })

  it('the LAST piece in the array owns a contested hex, so array order is meaningful', () => {
    const ab = rebuildBoardStateFromPieces([bp('a', 'g1'), bp('b', 'r1')])
    const ba = rebuildBoardStateFromPieces([bp('b', 'r1'), bp('a', 'g1')])
    expect(hexAt(ab, C, 1)?.boardPieceUID).toBe('b')
    expect(hexAt(ba, C, 1)?.boardPieceUID).toBe('a')
    // the conflict LIST is the same either way; the surface the map shows is not
    expect(sorted(ab.conflictedPieceUIDs)).toEqual(
      sorted(ba.conflictedPieceUIDs),
    )
  })

  it('pieces with an unregistered inventoryID are skipped: not rebuilt, not conflicts', () => {
    const result = rebuildBoardStateFromPieces([
      bp('real', 'g1'),
      bp('mystery', 'zz-from-the-future'),
    ])
    expect(result.boardPieces.map((p) => p.uid)).toEqual(['real'])
    expect(result.conflictedPieceUIDs).toEqual([])
  })

  it('an empty map is fine', () => {
    expect(rebuildBoardStateFromPieces([])).toEqual({
      boardHexes: {},
      boardPieces: [],
      conflictedPieceUIDs: [],
    })
  })

  it('a piece left floating after its support is deleted is unsupported, not conflicted', () => {
    // app-requirements.md lists, as a must-have inherited from Virtualscape,
    // "verify basic physics: every piece has something underneath it". The
    // app places and loads with `permissive: true`, so deleting the bottom of
    // a stack is allowed and leaves the top piece hovering. The owner chose a
    // separate derived unsupported (amber) list for that, independent of
    // conflicts (docs/unsupported-pieces-design.md, Q4).
    let board: Board = table
    board = place({
      board,
      pieceID: 'g1',
      at: C,
      altitude: 0,
      uid: 'bottom',
    }).board
    board = place({
      board,
      pieceID: 'g1',
      at: C,
      altitude: 1,
      uid: 'top',
    }).board

    const afterDelete = remove(board, 'bottom')
    expect(afterDelete.error).toBeUndefined() // nothing objected to the delete

    const { conflictedPieceUIDs } = rebuildBoardStateFromPieces(
      afterDelete.board.boardPieces,
    )
    expect(getUnsupportedPieceUIDs(afterDelete.board)).toEqual(['top'])
    expect(conflictedPieceUIDs).not.toContain('top')
  })
})

describe('a castle wall and the base under it', () => {
  const conflicts = (pieces: BoardPiece[]) =>
    sorted(rebuildBoardStateFromPieces(pieces).conflictedPieceUIDs)

  it.each([
    ['cbe', 'cwe'],
    ['cbs', 'cws'],
    ['cbc', 'cwc'],
    ['cbs', 'cwc'],
  ])('%s with %s directly on it is not a conflict', (baseID, wallID) => {
    for (const rotation of [0, 1, 2, 3, 4, 5]) {
      const base = bp('base', baseID, C, 0, rotation)
      const wall = bp('wall', wallID, C, 1, rotation)
      expect(conflicts([base, wall])).toEqual([])
      expect(conflicts([wall, base])).toEqual([])
    }
  })

  it('is not a conflict on land either', () => {
    expect(
      conflicts([
        bp('land', 'g1', C, 0),
        bp('base', 'cbs', C, 1),
        bp('wall', 'cws', C, 2),
      ]),
    ).toEqual([])
  })

  it('still flags a wall pushed into the base, at the same level', () => {
    expect(conflicts([bp('base', 'cbs'), bp('wall', 'cws')])).toEqual([
      'base',
      'wall',
    ])
  })

  it('still flags other pieces that share space with the pair', () => {
    const pair = [bp('base', 'cbs'), bp('wall', 'cws', C, 1)]
    expect(conflicts([...pair, bp('tile', 'g1', C, 4)])).toEqual([
      'tile',
      'wall',
    ])
    expect(conflicts([...pair, bp('second', 'cwc', C, 1)])).toEqual([
      'second',
      'wall',
    ])
    expect(conflicts([...pair, bp('second-base', 'cbc')])).toContain(
      'second-base',
    )
  })

  it('shows as fine when the pen places a wall on a base', () => {
    const board = place({
      board: table,
      pieceID: 'cbs',
      at: C,
      altitude: 0,
      uid: 'base',
    }).board
    const placed = place({
      board,
      pieceID: 'cws',
      at: C,
      altitude: 1,
      uid: 'wall',
    })
    expect(placed.error).toBeUndefined()
    expect(conflicts(placed.board.boardPieces)).toEqual([])
  })
})

it('reports glyph and objective marker contacts only when overlays follow land', () => {
  const pieces = [bp('glyph', 'y0', C)]
  const marker = {
    uid: 'objective',
    anchor: { ...C, altitude: 0 },
    size: 1,
    rotation: 0,
    style: 'black',
    content: { kind: 'number', value: 1 },
  } as const
  expect(
    sorted(
      rebuildBoardStateFromPieces(pieces, {}, true, [marker])
        .conflictedPieceUIDs,
    ),
  ).toEqual(['glyph', 'objective'])
  expect(
    rebuildBoardStateFromPieces(pieces, {}, false, [marker])
      .conflictedPieceUIDs,
  ).toEqual([])
})
