import { IDENTICAL_PIECE_MESSAGE } from './duplicatePieces'
import type { BoardHex, Piece } from '../types'
import { Pieces } from '../types'
import { addPiece } from './addPiece'
import { computeConflictedPieceUIDs } from './rebuildBoardState'
import { getUnsupportedPieceUIDs } from './unsupportedPieces'
import { getPieceSupport } from './pieceSupport'
import { getUnsupportedReasonText } from './supportReasonText'
import {
  getAttachedPieceSupport,
  isAttachedPieceID,
} from './attachedPieceSupport'
import { evaluateLaurAddonConflicts } from './laurAddonConflicts'
import { isLaurAddonSupported } from './laurAddonSupport'
import type { LaurAddonAim } from './laurAddonPlacement'
import { getPortAddon, isPortAddonPieceID } from './portPieces'
import {
  evaluateShipWallSupport,
  getShipWallSupportReasons,
} from './shipWallSupport'
import {
  type PlacementEvaluation,
  type ResolvedPlacement,
  type PlacementResolution,
  type PlacementPolicy,
  evaluatePlacementPlan,
  placementBlockedMessages,
  resolvePlacementPlan,
} from './placement'
import type { PlacementBoard } from './placement'

export type PlacementPreviewState = {
  resolution: PlacementResolution
  evaluation: PlacementEvaluation
  unsupported: boolean
  unsupportedReason?: string
  automaticBases?: ResolvedPlacement[]
}

export type PlacementPreviewProblem = {
  kind: 'refused' | 'conflicted' | 'unsupported'
  text: string
}

export type PlacementPreviewDiagnostic = {
  status: PlacementEvaluation['status']
  reason: string | null | undefined
  unsupported: boolean
  unsupportedReason?: string
}

type AttachedPreviewSupport = {
  unsupported: boolean
  unsupportedReason?: string
}

const attachedPreviewSupportCache = new WeakMap<
  PlacementBoard,
  Map<string, AttachedPreviewSupport>
>()
const previewReasonCache = new WeakMap<PlacementBoard, Map<string, string>>()
const PREVIEW_CACHE_LIMIT = 256
const boardUnsupportedCache = new WeakMap<PlacementBoard, ReadonlySet<string>>()

/** Checks the whole board, so it runs once per board, not once per hex. */
function getBoardUnsupportedUIDs(board: PlacementBoard) {
  let unsupportedUIDs = boardUnsupportedCache.get(board)
  if (!unsupportedUIDs) {
    unsupportedUIDs = new Set(getUnsupportedPieceUIDs(board))
    boardUnsupportedCache.set(board, unsupportedUIDs)
  }
  return unsupportedUIDs
}

function cachePreviewValue<T>(cache: Map<string, T>, key: string, value: T) {
  if (cache.size >= PREVIEW_CACHE_LIMIT) {
    const oldestKey = cache.keys().next().value
    if (oldestKey !== undefined) cache.delete(oldestKey)
  }
  cache.set(key, value)
}

const targetKey = (piece: Piece, resolution: ResolvedPlacement, suffix = '') =>
  [
    piece.id,
    resolution.coords.q,
    resolution.coords.r,
    resolution.coords.s,
    resolution.altitude,
    resolution.rotation,
    suffix,
  ].join('~')

function getAttachedPreviewSupport(
  board: PlacementBoard,
  piece: Piece,
  resolution: ResolvedPlacement,
): AttachedPreviewSupport {
  const key = targetKey(piece, resolution)
  let cache = attachedPreviewSupportCache.get(board)
  if (!cache) {
    cache = new Map()
    attachedPreviewSupportCache.set(board, cache)
  }
  const cached = cache.get(key)
  if (cached) return cached

  const previewPiece = {
    uid: 'placement-preview-attached-piece',
    inventoryID: piece.id,
    altitude: resolution.altitude,
    rotation: resolution.rotation,
    pieceCoords: resolution.coords,
  }
  const unsupportedUIDs = getBoardUnsupportedUIDs(board)
  const support = getAttachedPieceSupport(board, previewPiece, {
    isSupportedProvider: (uid) => !unsupportedUIDs.has(uid),
  })
  const result = {
    unsupported: Boolean(support && !support.supported),
    ...(support && !support.supported
      ? {
          unsupportedReason: getUnsupportedReasonText(
            board,
            previewPiece,
            unsupportedUIDs,
          ),
        }
      : {}),
  }
  cachePreviewValue(cache, key, result)
  return result
}

function getCachedPreviewReason(
  board: PlacementBoard,
  key: string,
  create: () => string,
) {
  let cache = previewReasonCache.get(board)
  if (!cache) {
    cache = new Map()
    previewReasonCache.set(board, cache)
  }
  const cached = cache.get(key)
  if (cached) return cached
  const reason = create()
  cachePreviewValue(cache, key, reason)
  return reason
}

export function getPlacementPreviewProblem(
  status: PlacementPreviewDiagnostic['status'],
  reason: PlacementPreviewDiagnostic['reason'],
  unsupported: PlacementPreviewDiagnostic['unsupported'],
  unsupportedReason?: PlacementPreviewDiagnostic['unsupportedReason'],
  mode: PlacementPolicy['mode'] = 'smart',
): PlacementPreviewProblem | null {
  if (status === 'blocked' && reason === 'duplicatePiece') {
    return { kind: 'refused', text: IDENTICAL_PIECE_MESSAGE }
  }
  if (status === 'blocked') {
    return {
      kind: 'refused',
      text:
        placementBlockedMessages[
          reason as keyof typeof placementBlockedMessages
        ] ??
        (mode === 'exact'
          ? 'This piece cannot be placed on that surface.'
          : 'This placement is not allowed.'),
    }
  }
  if (status === 'conflict') {
    return {
      kind: 'conflicted',
      text: reason ? `Conflicted: ${reason}` : 'Conflicted',
    }
  }
  if (unsupported && unsupportedReason) {
    return {
      kind: 'unsupported',
      text: `Unsupported: ${unsupportedReason}`,
    }
  }
  return null
}

export function getMostImportantPlacementPreviewProblem<
  T extends PlacementPreviewDiagnostic,
>(diagnostics: readonly T[], mode: PlacementPolicy['mode'] = 'smart') {
  const priority = { refused: 0, conflicted: 1, unsupported: 2 } as const
  return diagnostics
    .map((diagnostic) => ({
      diagnostic,
      problem: getPlacementPreviewProblem(
        diagnostic.status,
        diagnostic.reason,
        diagnostic.unsupported,
        diagnostic.unsupportedReason,
        mode,
      ),
    }))
    .filter(
      (
        result,
      ): result is {
        diagnostic: T
        problem: PlacementPreviewProblem
      } => result.problem !== null,
    )
    .sort(
      (first, second) =>
        priority[first.problem.kind] - priority[second.problem.kind],
    )[0]
}

export function getPlacementPreviewState(
  piece: Piece,
  pointerHex: BoardHex,
  rotation: number,
  board: PlacementBoard,
  worldPoint?: { x: number; z: number },
  glyphsFollowLand = true,
  policy?: PlacementPolicy,
  laurAddonAim?: LaurAddonAim | null,
): PlacementPreviewState {
  const plan = resolvePlacementPlan(piece, pointerHex, rotation, board, {
    deferOffMapCheck: true,
    worldPoint,
    policy,
    laurAddonAim,
  })
  const { resolution } = plan
  const evaluation = evaluatePlacementPlan(board, plan, { glyphsFollowLand })
  let unsupported = false
  let unsupportedReason: string | undefined
  if (policy?.mode === 'exact' && !('blocked' in resolution)) {
    let simulated = board
    for (const [index, target] of [
      ...(plan.automaticBases ?? []),
      resolution,
    ].entries()) {
      const placed = addPiece({
        piece: target.piece,
        pieceCoords: target.coords,
        placementAltitude: target.altitude,
        rotation: target.rotation,
        boardHexes: simulated.boardHexes,
        boardPieces: simulated.boardPieces,
        hexMap: board.hexMap,
        uid: `exact-preview-${index}`,
        isVsTile: false,
        permissive: true,
        allowUnsupportedGlyph: false,
        allowDuplicate: false,
        glyphsFollowLand,
      })
      simulated = {
        ...simulated,
        boardHexes: placed.newBoardHexes,
        boardPieces: placed.newBoardPieces,
      }
    }
    const uid = `exact-preview-${plan.automaticBases?.length ?? 0}`
    const placed = simulated.boardPieces.find((bp) => bp.uid === uid)
    const unsupportedUIDs = new Set(getUnsupportedPieceUIDs(simulated))
    unsupported =
      unsupportedUIDs.has(uid) ||
      Boolean(
        piece.isObstaclePiece &&
          placed &&
          !getPieceSupport(simulated, placed).supported,
      )
    if (unsupported && placed) {
      unsupportedReason = getCachedPreviewReason(
        board,
        targetKey(
          piece,
          resolution,
          `exact:${plan.automaticBases
            ?.map(
              ({ piece: base, coords, altitude, rotation }) =>
                `${base.id}:${coords.q}:${coords.r}:${altitude}:${rotation}`,
            )
            .join(',')}:${glyphsFollowLand}`,
        ),
        () => getUnsupportedReasonText(simulated, placed, unsupportedUIDs),
      )
    }
    if (
      unsupported &&
      evaluation.status === 'conflict' &&
      evaluation.reason?.includes('support') &&
      !computeConflictedPieceUIDs(
        simulated.boardPieces,
        glyphsFollowLand,
      ).includes(uid)
    ) {
      evaluation.status = 'ok'
    }
  }
  if (
    isAttachedPieceID(piece.id) &&
    policy?.mode !== 'exact' &&
    !('blocked' in resolution)
  ) {
    const support = getAttachedPreviewSupport(board, piece, resolution)
    unsupported = support.unsupported
    unsupportedReason = support.unsupportedReason
  }
  if (isPortAddonPieceID(piece.id) && !('blocked' in resolution)) {
    const previewPiece = {
      uid: 'placement-preview-laur-addon',
      inventoryID: piece.id,
      altitude: resolution.altitude,
      rotation: resolution.rotation,
      pieceCoords: resolution.coords,
    }
    unsupported = isLaurAddonSupported(board, previewPiece) === 'unsupported'
    const conflicted = evaluateLaurAddonConflicts(
      [...board.boardPieces, previewPiece],
      board.boardHexes,
    ).includes(previewPiece.uid)
    if (conflicted && evaluation.status !== 'blocked') {
      evaluation.status = 'conflict'
      evaluation.reason = 'Conflicts with a Laur add-on'
    }
    if (unsupported) {
      const evaluationSupportReason =
        getPortAddon(piece.id)?.family === 'void'
          ? 'Missing required pylon ports'
          : 'Missing required Laur pillar ports'
      const supportReason = getCachedPreviewReason(
        board,
        targetKey(piece, resolution, 'laur-addon'),
        () => {
          const unsupportedUIDs = getBoardUnsupportedUIDs(board)
          return getUnsupportedReasonText(board, previewPiece, unsupportedUIDs)
        },
      )
      unsupportedReason = supportReason
      evaluation.reason = evaluation.reason
        ? `${evaluation.reason}; ${evaluationSupportReason}`
        : evaluationSupportReason
    }
  }
  if (piece.id === Pieces.shipWall && !('blocked' in resolution)) {
    // Ship Walls may be placed anywhere; this only flags them amber.
    const unsupportedUIDs = getBoardUnsupportedUIDs(board)
    const support = evaluateShipWallSupport(
      {
        altitude: resolution.altitude,
        rotation: resolution.rotation,
        pieceCoords: resolution.coords,
      },
      board.boardHexes,
      board.boardPieces,
      (uid) => !unsupportedUIDs.has(uid),
      (uid) => {
        const land = board.boardPieces.find(
          (candidate) => candidate.uid === uid,
        )
        return Boolean(
          land &&
            getPieceSupport(board, land, {
              isSupportedProvider: (providerUID) =>
                !unsupportedUIDs.has(providerUID),
              excludedShipDeckUID: 'placement-preview-ship-wall',
            }).supported,
        )
      },
    )
    unsupported = !support.supported
    if (unsupported) {
      const evaluationSupportReason =
        getShipWallSupportReasons(support).join('; ')
      const previewPiece = {
        uid: 'placement-preview-ship-wall',
        inventoryID: piece.id,
        altitude: resolution.altitude,
        rotation: resolution.rotation,
        pieceCoords: resolution.coords,
      }
      const supportReason = getCachedPreviewReason(
        board,
        targetKey(piece, resolution, 'ship-wall'),
        () => {
          return getUnsupportedReasonText(board, previewPiece, unsupportedUIDs)
        },
      )
      unsupportedReason = supportReason
      evaluation.reason = evaluation.reason
        ? `${evaluation.reason}; ${evaluationSupportReason}`
        : evaluationSupportReason
    }
  }
  return {
    resolution,
    evaluation,
    unsupported,
    ...(unsupportedReason ? { unsupportedReason } : {}),
    ...(plan.automaticBases ? { automaticBases: plan.automaticBases } : {}),
  }
}
