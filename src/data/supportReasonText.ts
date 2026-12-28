import type { BoardPiece } from '../types'
import { Pieces } from '../types'
import {
  getDerivedPieceSupport,
  isAttachedPieceID,
} from './attachedPieceSupport'
import type { PieceSupportBoard, SupportReason } from './pieceSupport'

export function getSupportReasonText(code: SupportReason['code']): string {
  const messages: Record<SupportReason['code'], string> = {
    unknownPiece: 'Unknown piece',
    invalidRotation: 'Invalid rotation',
    noSupportUnderFootprint: 'Nothing under it',
    missingPortPillar: 'Missing pillar port',
    missingShipWallInterface: 'Ship Wall not connected at the bottom or deck',
    missingLandInterlock: 'No land for it to hold onto',
    ladderStackNotAnchored: 'No land beside the ladder to hold it',
    missingRoadWallInterlocks: 'Road wall needs land along its whole side',
    missingFortressBannerBattlement: 'Fortress Banner needs a battlement',
  }
  return messages[code]
}

export function getUnsupportedReasonText(
  board: PieceSupportBoard,
  piece: BoardPiece,
  unsupportedUIDs: ReadonlySet<string>,
): string {
  const direct = getDerivedPieceSupport(board, piece)
  if (!direct.supported) return getSupportReasonText(direct.reason.code)
  const cascade = getDerivedPieceSupport(board, piece, {
    isSupportedProvider: (uid) => !unsupportedUIDs.has(uid),
  })
  if (cascade.supported) return 'Support could not be determined'
  if (piece.inventoryID === Pieces.shipWall) {
    return getSupportReasonText('missingShipWallInterface')
  }
  // These interlock with land beside them; everything else rests on pieces.
  return isAttachedPieceID(piece.inventoryID) ||
    piece.inventoryID === Pieces.shipWall
    ? 'Interlocked with unsupported pieces'
    : 'Resting on unsupported pieces'
}
