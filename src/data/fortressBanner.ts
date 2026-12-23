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

export function getFortressBannerPair(
  piece: BoardPiece,
  boardPieces: readonly BoardPiece[],
) {
  if (piece.inventoryID === Pieces.fortressBanner) {
    const battlement = getFortressBannerBattlement(piece, boardPieces)
    return battlement ? [piece, battlement] : [piece]
  }
  if (piece.inventoryID !== Pieces.battlement) return [piece]
  const edgeID = getPieceEdgeId(piece)
  const banner = boardPieces.find(
    (candidate) =>
      candidate.inventoryID === Pieces.fortressBanner &&
      candidate.altitude === piece.altitude &&
      candidate.rotation === piece.rotation &&
      candidate.pieceCoords.q === piece.pieceCoords.q &&
      candidate.pieceCoords.r === piece.pieceCoords.r &&
      candidate.pieceCoords.s === piece.pieceCoords.s &&
      getPieceEdgeId(candidate) === edgeID,
  )
  return banner ? [piece, banner] : [piece]
}

/** Keep the banner attached when its battlement is selected for transforms. */
export function includeFortressBannerPairs(
  pieces: BoardPiece[],
  boardPieces: BoardPiece[],
) {
  const expanded = [...pieces]
  const seen = new Set(pieces.map((piece) => piece.uid))
  for (let index = 0; index < expanded.length; index += 1) {
    for (const pairMember of getFortressBannerPair(
      expanded[index],
      boardPieces,
    )) {
      if (seen.has(pairMember.uid)) continue
      seen.add(pairMember.uid)
      expanded.push(pairMember)
    }
  }
  return expanded
}
