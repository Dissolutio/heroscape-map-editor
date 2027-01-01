import type { BoardHex, BoardPiece } from '../types'
import { Pieces } from '../types'
import { createEmptyBoardHex } from '../utils/hex-gen'
import { genBoardHexID } from '../utils/map-utils'
import { getBattlementStrokeEdge } from './battlementPlacement'
import { getHexEdgeMidpoint } from './edgeAim'
import { edgeIdFromHex } from './hexGrid/edgesAndNodes'
import { getPieceEdgeAnchor, getPieceEdgeId } from './hexGrid/pieceFeatures'
import type { PlacementBoard, PlacementPolicy } from './placement'

/**
 * The edge of the pointed hex a Fortress Banner goes on. Pointing at an edge
 * with a battlement takes that edge; anywhere else the banner keeps the
 * rotation it has, like any other piece.
 */
export function getFortressBannerEdge(
  pointerHex: BoardHex,
  point: { x: number; z: number } | undefined,
  rotation: number,
  { boardPieces }: Pick<PlacementBoard, 'boardPieces'>,
  policy?: PlacementPolicy,
) {
  const kept = ((Math.round(rotation) % 6) + 6) % 6
  const edge = point && getBattlementStrokeEdge(pointerHex, point)
  if (edge === undefined) return kept
  const level =
    policy?.mode === 'exact' ? policy.displayedLevel : pointerHex.altitude
  const edgeId = edgeIdFromHex(pointerHex, edge)
  return boardPieces.some(
    (piece) =>
      piece.inventoryID === Pieces.battlement &&
      piece.altitude === level - 1 &&
      getPieceEdgeId(piece) === edgeId,
  )
    ? edge
    : kept
}

/**
 * Where to aim for this battlement itself: the land hex that holds it, and the
 * middle of its edge.
 */
export function getBattlementAim(
  battlement: BoardPiece,
  boardHexes: PlacementBoard['boardHexes'],
) {
  const anchor = getPieceEdgeAnchor(battlement)
  const edgeId = getPieceEdgeId(battlement)
  if (!anchor || !edgeId) return
  const edge = [0, 1, 2, 3, 4, 5].find(
    (index) => edgeIdFromHex(anchor, index) === edgeId,
  )
  if (edge === undefined) return
  const altitude = battlement.altitude + 1
  const id = genBoardHexID({ ...anchor, altitude })
  const hex: BoardHex = boardHexes[id] ?? {
    ...createEmptyBoardHex(anchor),
    id,
    altitude,
  }
  return { hex, point: getHexEdgeMidpoint(hex, edge) }
}
