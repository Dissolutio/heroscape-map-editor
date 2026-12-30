import type { BoardHex } from '../types'
import { Pieces } from '../types'
import { HEXGRID_HEX_APOTHEM } from '../utils/constants'
import { cubeToPixel } from '../utils/hex-utils'
import { getAttachedPieceSupport } from './attachedPieceSupport'
import type { FortressBannerAim } from './fortressBannerAim'
import { aimFortressBanner, getHexEdgeMidpoint } from './fortressBannerAim'
import { getPieceEdgeId } from './hexGrid/pieceFeatures'
import type { IgnoredPieceUIDs } from './ignoredPieceUIDs'
import { toIgnoredPieceUIDSet } from './ignoredPieceUIDs'
import {
  evaluatePlacement,
  isPlacementBlocked,
  type PlacementBoard,
  type PlacementPolicy,
  resolvePlacement,
} from './placement'
import { piecesSoFar } from './pieces'

const ALL_EDGES = [0, 1, 2, 3, 4, 5]
const CENTER_EPSILON = 1e-5
export const BATTLEMENT_STROKE_MAX_EDGE_DISTANCE = HEXGRID_HEX_APOTHEM / 2

export function getBattlementOuterEdges(
  pointerHex: BoardHex,
  board: PlacementBoard,
  policy?: PlacementPolicy,
  ignoreUID?: IgnoredPieceUIDs,
) {
  const piece = piecesSoFar[Pieces.battlement]
  const ignoredUIDs = toIgnoredPieceUIDSet(ignoreUID)
  return ALL_EDGES.filter((rotation) => {
    const resolution = resolvePlacement(piece, pointerHex, rotation, board, {
      deferOffMapCheck: true,
      ignoreUID,
      policy,
    })
    if (isPlacementBlocked(resolution)) return false

    const edgeId = getPieceEdgeId({
      inventoryID: piece.id,
      pieceCoords: resolution.coords,
      rotation: resolution.rotation,
    })
    if (!edgeId) return false
    const edgeAlreadyOccupied = board.boardPieces.some(
      (candidate) =>
        candidate.inventoryID === Pieces.battlement &&
        candidate.altitude === resolution.altitude &&
        !ignoredUIDs.has(candidate.uid) &&
        getPieceEdgeId(candidate) === edgeId,
    )
    if (edgeAlreadyOccupied) return false

    const evaluation = evaluatePlacement(board, resolution, { ignoreUID })
    if (evaluation.status !== 'ok') return false
    return (
      getAttachedPieceSupport(
        board,
        {
          inventoryID: piece.id,
          pieceCoords: resolution.coords,
          altitude: resolution.altitude,
          rotation: resolution.rotation,
        },
        {
          isSupportedProvider: (uid) => !ignoredUIDs.has(uid),
        },
      )?.supported === true
    )
  })
}

export function aimBattlementEdge(
  previous: FortressBannerAim | null,
  pointerHex: BoardHex,
  worldPoint: { x: number; z: number } | undefined,
  outerEdges: number[],
  penRotation: number,
): FortressBannerAim {
  const fits = outerEdges
  const rotation = ((penRotation % 6) + 6) % 6
  // With no outer edge it holds still, so it doesn't spin across the table.
  if (!worldPoint || !fits.length) {
    return {
      hexID: pointerHex.id,
      fits,
      over: rotation,
      rotation,
    }
  }
  const center = cubeToPixel(pointerHex)
  if (
    Math.hypot(worldPoint.x - center.x, worldPoint.z - center.y) <=
    CENTER_EPSILON
  ) {
    return {
      hexID: pointerHex.id,
      fits,
      over: rotation,
      rotation,
    }
  }
  return (
    aimFortressBanner(previous, pointerHex, worldPoint, fits, rotation) ?? {
      hexID: pointerHex.id,
      fits,
      over: rotation,
      rotation,
    }
  )
}

let penAim: FortressBannerAim | null = null
let penAimBoardPieces: PlacementBoard['boardPieces'] | undefined

export function getBattlementPenAim(
  pointerHex: BoardHex,
  worldPoint: { x: number; z: number } | undefined,
  penRotation: number,
  board: PlacementBoard,
  policy?: PlacementPolicy,
) {
  const previous = penAimBoardPieces === board.boardPieces ? penAim : null
  penAim = aimBattlementEdge(
    previous,
    pointerHex,
    worldPoint,
    getBattlementOuterEdges(pointerHex, board, policy),
    penRotation,
  )
  penAimBoardPieces = board.boardPieces
  return penAim
}

export type BattlementStrokePlacement = 'placed' | 'skip' | 'stop'

export function getBattlementStrokeEdge(
  hex: BoardHex,
  point: { x: number; z: number },
) {
  let nearest: number | undefined
  let nearestDistance = Number.POSITIVE_INFINITY
  for (const edge of ALL_EDGES) {
    const midpoint = getHexEdgeMidpoint(hex, edge)
    const distance = Math.hypot(point.x - midpoint.x, point.z - midpoint.z)
    if (distance < nearestDistance) {
      nearest = edge
      nearestDistance = distance
    }
  }
  if (nearest === undefined) return undefined
  // How far in from the edge itself, so its whole length counts
  const center = cubeToPixel(hex)
  const midpoint = getHexEdgeMidpoint(hex, nearest)
  const toEdge = { x: midpoint.x - center.x, z: midpoint.z - center.y }
  const reached =
    ((point.x - center.x) * toEdge.x + (point.z - center.y) * toEdge.z) /
    HEXGRID_HEX_APOTHEM
  return HEXGRID_HEX_APOTHEM - reached <= BATTLEMENT_STROKE_MAX_EDGE_DISTANCE
    ? nearest
    : undefined
}

export function getBattlementStrokePath(
  from: { x: number; z: number } | undefined,
  to: { x: number; z: number },
) {
  if (!from) return [to]
  const distance = Math.hypot(to.x - from.x, to.z - from.z)
  const step = BATTLEMENT_STROKE_MAX_EDGE_DISTANCE / 2
  const steps = Math.max(1, Math.ceil(distance / step))
  return Array.from({ length: steps }, (_, index) => {
    const fraction = (index + 1) / steps
    return {
      x: from.x + (to.x - from.x) * fraction,
      z: from.z + (to.z - from.z) * fraction,
    }
  })
}

export function paintBattlementStrokeEdge(
  pointerHex: BoardHex,
  point: { x: number; z: number },
  getBoard: () => PlacementBoard,
  policy: PlacementPolicy | undefined,
  placeEdge: (rotation: number) => BattlementStrokePlacement,
): BattlementStrokePlacement {
  const edge = getBattlementStrokeEdge(pointerHex, point)
  if (
    edge === undefined ||
    !getBattlementOuterEdges(pointerHex, getBoard(), policy).includes(edge)
  )
    return 'skip'
  return placeEdge(edge)
}
