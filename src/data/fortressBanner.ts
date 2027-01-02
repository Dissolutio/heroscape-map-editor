import type { BoardPiece } from '../types'
import { Pieces } from '../types'
import { getPieceEdgeId } from './hexGrid/pieceFeatures'

type PiecePose = Pick<
  BoardPiece,
  'inventoryID' | 'pieceCoords' | 'rotation' | 'altitude'
>

/** The battlement a banner is physically attached to, if it is still present. */
export function getFortressBannerBattlement(
  banner: PiecePose,
  boardPieces: readonly BoardPiece[],
) {
  if (banner.inventoryID !== Pieces.fortressBanner) return undefined
  const edgeID = getPieceEdgeId(banner)
  if (!edgeID) return undefined
  return boardPieces.find(
    (piece) =>
      piece.inventoryID === Pieces.battlement &&
      piece.altitude === banner.altitude &&
      piece.rotation === banner.rotation &&
      piece.pieceCoords.q === banner.pieceCoords.q &&
      piece.pieceCoords.r === banner.pieceCoords.r &&
      piece.pieceCoords.s === banner.pieceCoords.s &&
      getPieceEdgeId(piece) === edgeID,
  )
}
