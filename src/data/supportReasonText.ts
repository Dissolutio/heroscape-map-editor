import {
  getPieceSupport,
  type PieceSupportBoard,
  type SupportReason,
} from './pieceSupport'
import type { BoardPiece } from '../types'

export function getSupportReasonText(code: SupportReason['code']): string {
  const messages: Record<SupportReason['code'], string> = {
    unknownPiece: 'Unknown piece',
    invalidRotation: 'Invalid rotation',
    noSupportUnderFootprint: 'Nothing under it',
    missingPortPillar: 'Missing pillar port',
    missingShipWallInterface: 'Ship Wall not locked to a deck',
  }
  return messages[code]
}

export function getUnsupportedReasonText(
  board: PieceSupportBoard,
  piece: BoardPiece,
  unsupportedUIDs: ReadonlySet<string>,
): string {
  const direct = getPieceSupport(board, piece)
  if (!direct.supported) return getSupportReasonText(direct.reason.code)
  const cascade = getPieceSupport(board, piece, {
    isSupportedProvider: (uid) => !unsupportedUIDs.has(uid),
  })
  return cascade.supported
    ? 'Support could not be determined'
    : 'Resting on unsupported pieces'
}
