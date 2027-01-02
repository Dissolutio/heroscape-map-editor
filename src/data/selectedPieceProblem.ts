import type { BoardPiece } from '../types'
import { getIsBelowTable, HANGS_INTO_TABLE_MESSAGE } from './hexGrid/pieceCells'
import type { PieceSupportBoard } from './pieceSupport'
import { getUnsupportedReasonText } from './supportReasonText'

export type SelectedPieceProblem = {
  kind: 'conflicted' | 'unsupported'
  text: string
}

/** One short line on why a selection is red or amber; red comes first. */
export function getSelectedPieceProblem(
  board: PieceSupportBoard,
  selectedPieces: readonly BoardPiece[],
  conflictedPieceUIDs: readonly string[],
  unsupportedPieceUIDs: readonly string[],
): SelectedPieceProblem | null {
  const isMulti = selectedPieces.length > 1
  const conflicted = selectedPieces.filter((piece) =>
    conflictedPieceUIDs.includes(piece.uid),
  )
  if (conflicted.length) {
    if (isMulti) {
      return { kind: 'conflicted', text: `${conflicted.length} conflicted` }
    }
    return {
      kind: 'conflicted',
      text: getIsBelowTable(conflicted[0])
        ? `Conflicted: ${HANGS_INTO_TABLE_MESSAGE}`
        : 'Conflicted',
    }
  }
  const unsupportedUIDs = new Set(unsupportedPieceUIDs)
  const unsupported = selectedPieces.filter((piece) =>
    unsupportedUIDs.has(piece.uid),
  )
  if (!unsupported.length) return null
  if (isMulti) {
    return { kind: 'unsupported', text: `${unsupported.length} unsupported` }
  }
  return {
    kind: 'unsupported',
    text: `Unsupported: ${getUnsupportedReasonText(board, unsupported[0], unsupportedUIDs)}`,
  }
}
