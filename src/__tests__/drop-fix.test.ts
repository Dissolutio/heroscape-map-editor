import { describe, expect, it } from 'vitest'
import { getDropFix } from '../data/dropFix'
import { applyPieceMoves } from '../data/movePieces'
import { computeConflictedPieceUIDs } from '../data/rebuildBoardState'
import { getUnsupportedPieceUIDs } from '../data/unsupportedPieces'
import { type Board, makeTable, place } from './helpers/board'

const { center, ...table } = makeTable()

function build(pieces: [uid: string, pieceID: string, altitude: number][]) {
  let board: Board = table
  for (const [uid, pieceID, altitude] of pieces)
    board = place({
      board,
      pieceID,
      at: center,
      altitude,
      uid,
      permissive: true,
    }).board
  return board
}

function fixFor(board: Board, uid: string) {
  const boardPiece = board.boardPieces.find((item) => item.uid === uid)
  if (!boardPiece) throw new Error(`${uid} is not on the board`)
  return getDropFix(
    {
      ...board,
      conflictedPieceUIDs: computeConflictedPieceUIDs(board.boardPieces),
    },
    boardPiece,
    getUnsupportedPieceUIDs(board),
  )
}

describe('getDropFix', () => {
  it('drops a floating tile onto the bare table', () => {
    const board = build([['float', 'g7', 3]])
    const fix = fixFor(board, 'float')
    expect(fix?.level).toBe(1)
    const moved = applyPieceMoves(
      { ...board, conflictedPieceUIDs: [] },
      fix?.moves ?? [],
    )
    expect(moved?.unsupportedPieceUIDs).toEqual([])
    expect(moved?.boardPieces[0].altitude).toBe(0)
  })

  it('stops on the land below', () => {
    const board = build([
      ['floor', 'r7', 0],
      ['float', 'g7', 4],
    ])
    expect(fixFor(board, 'float')?.level).toBe(2)
  })

  it('has nothing for a supported piece', () => {
    const board = build([
      ['floor', 'r7', 0],
      ['top', 'g7', 1],
    ])
    expect(fixFor(board, 'top')).toBeNull()
  })

  it('does not drop a piece that would leave another one unsupported', () => {
    const board = build([
      ['float', 'r7', 3],
      ['top', 'g7', 4],
    ])
    const boardPiece = board.boardPieces.find(({ uid }) => uid === 'float')
    if (!boardPiece) throw new Error('float is not on the board')
    const state = { ...board, conflictedPieceUIDs: [] }
    expect(getDropFix(state, boardPiece, ['float'])).toBeNull()
    // Floating with it already: the lower one goes first
    expect(getDropFix(state, boardPiece, ['float', 'top'])?.level).toBe(1)
  })

  it('leaves conflicts to the user', () => {
    const board = build([
      ['a', 'r7', 3],
      ['b', 'g7', 3],
    ])
    expect(fixFor(board, 'a')).toBeNull()
    expect(fixFor(board, 'b')).toBeNull()
  })
})
