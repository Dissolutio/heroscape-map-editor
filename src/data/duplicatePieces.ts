import type { BoardPiece, BoardPieces } from '../types'
import {
  getPieceFootprintCells,
  hasCellFootprint,
  isBlockedHexesPieceID,
} from './hexGrid/pieceCells'
import { getPieceEdgeId } from './hexGrid/pieceFeatures'
import { piecesSoFar } from './pieces'
import getPieceTemplateCoords from './rotationTransforms'

type PieceIdentity = Pick<
  BoardPiece,
  'inventoryID' | 'pieceCoords' | 'rotation' | 'altitude'
>

const coordinateKey = ({ q, r, s }: PieceIdentity['pieceCoords']) =>
  `${q},${r},${s}`

export const IDENTICAL_PIECE_MESSAGE = 'An identical piece is already there'

export function getPieceIdentityKey(piece: PieceIdentity) {
  const definition = piecesSoFar[piece.inventoryID]
  const edgeID = getPieceEdgeId(piece)
  const cells =
    hasCellFootprint(piece.inventoryID) ||
    isBlockedHexesPieceID(piece.inventoryID)
      ? [
          ...getPieceFootprintCells(piece).map(({ cell }) => cell),
          ...(edgeID ? [edgeID] : []),
        ]
      : definition
        ? getPieceTemplateCoords({
            clickedHex: piece.pieceCoords,
            rotation: piece.rotation,
            template: definition.template,
            isVsTile: false,
          }).map(coordinateKey)
        : [coordinateKey(piece.pieceCoords)]

  // Imported attachments can have a saved pose with no supported feature.
  // An empty footprint provides no evidence that two poses overlap.
  if (!cells.length) {
    return JSON.stringify([
      piece.inventoryID,
      piece.altitude,
      coordinateKey(piece.pieceCoords),
      ((piece.rotation % 6) + 6) % 6,
    ])
  }

  return JSON.stringify([
    piece.inventoryID,
    piece.altitude,
    [...new Set(cells)].sort(),
  ])
}

export function findIdenticalPiece(
  boardPieces: BoardPieces,
  candidate: PieceIdentity,
  ignoreUID?: string,
) {
  const key = getPieceIdentityKey(candidate)
  return boardPieces.find(
    (piece) => piece.uid !== ignoreUID && getPieceIdentityKey(piece) === key,
  )
}

export function dropDuplicatePieces<T extends PieceIdentity & { uid?: string }>(
  boardPieces: T[],
) {
  const seen = new Set<string>()
  const kept: T[] = []
  const dropped: T[] = []

  for (const piece of boardPieces) {
    const key = getPieceIdentityKey(piece)
    if (seen.has(key)) {
      dropped.push(piece)
    } else {
      seen.add(key)
      kept.push(piece)
    }
  }

  return { boardPieces: kept, droppedPieces: dropped }
}
