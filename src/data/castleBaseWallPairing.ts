import type { BoardPiece } from '../types'
import { PiecePrefixes } from '../types'

const sameHex = (a: BoardPiece, b: BoardPiece) =>
  a.pieceCoords.q === b.pieceCoords.q &&
  a.pieceCoords.r === b.pieceCoords.r &&
  a.pieceCoords.s === b.pieceCoords.s

const findCastleBaseWallPartner = (
  piece: BoardPiece,
  boardPieces: BoardPiece[],
) => {
  if (piece.inventoryID.startsWith(PiecePrefixes.castleBase)) {
    return boardPieces.find(
      (candidate) =>
        candidate.inventoryID.startsWith(PiecePrefixes.castleWall) &&
        candidate.altitude === piece.altitude + 1 &&
        sameHex(piece, candidate),
    )
  }
  if (piece.inventoryID.startsWith(PiecePrefixes.castleWall)) {
    return boardPieces.find(
      (candidate) =>
        candidate.inventoryID.startsWith(PiecePrefixes.castleBase) &&
        candidate.altitude === piece.altitude - 1 &&
        sameHex(piece, candidate),
    )
  }
  return undefined
}

export function includeCastleBaseWallPairs(
  pieces: BoardPiece[],
  boardPieces: BoardPiece[],
): BoardPiece[] {
  const expanded = [...pieces]
  const seen = new Set(pieces.map((piece) => piece.uid))
  for (let index = 0; index < expanded.length; index++) {
    const partner = findCastleBaseWallPartner(expanded[index], boardPieces)
    if (!partner || seen.has(partner.uid)) continue
    seen.add(partner.uid)
    expanded.push(partner)
  }
  return expanded
}

export function hasCastleBaseWallPair(
  pieces: BoardPiece[],
  boardPieces: BoardPiece[],
) {
  const pieceIDs = new Set(pieces.map((piece) => piece.uid))
  return pieces.some((piece) => {
    const partner = findCastleBaseWallPartner(piece, boardPieces)
    return !!partner && pieceIDs.has(partner.uid)
  })
}
