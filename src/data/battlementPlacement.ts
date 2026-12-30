import type { BoardHex } from '../types'
import { Pieces } from '../types'
import { cubeToPixel } from '../utils/hex-utils'
import { getAttachedPieceSupport } from './attachedPieceSupport'
import type { FortressBannerAim } from './fortressBannerAim'
import { aimFortressBanner } from './fortressBannerAim'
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
  const fits = outerEdges.length ? outerEdges : ALL_EDGES
  const rotation = ((penRotation % 6) + 6) % 6
  if (!worldPoint) {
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

export function paintBattlementOuterEdges(
  pointerHex: BoardHex,
  getBoard: () => PlacementBoard,
  policy: PlacementPolicy | undefined,
  placeEdge: (rotation: number) => BattlementStrokePlacement,
) {
  const attempted = new Set<number>()
  let placed = 0
  while (true) {
    const edge = getBattlementOuterEdges(pointerHex, getBoard(), policy).find(
      (rotation) => !attempted.has(rotation),
    )
    if (edge === undefined) return placed
    attempted.add(edge)
    const result = placeEdge(edge)
    if (result === 'stop') return placed
    if (result === 'placed') placed += 1
  }
}
