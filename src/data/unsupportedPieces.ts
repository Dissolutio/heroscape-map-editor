import type { BoardHexes, BoardPiece, BoardPieces, HexMap } from '../types'
import { Pieces } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import {
  buildLadderIndex,
  getAttachedPieceSupport,
  isAttachedPieceID,
} from './attachedPieceSupport'
import { buildPillarPortIndex } from './laurAddonSupport'
import { getPieceSupport, type PieceSupportOptions } from './pieceSupport'
import { piecesSoFar } from './pieces'
import { isPortAddonPieceID } from './portPieces'
import { buildShipDeckIndex } from './shipDeck'
import { getShipWallLevel } from './shipWallSupport'
import { verticalSupportTemplates } from './vertical-obstruction-templates'

/** Solid and fluid land, generic land and wall walk included. */
const isLandPiece = (piece: BoardPiece) => {
  const terrain = piecesSoFar[piece.inventoryID]?.terrain
  return (
    terrain !== undefined &&
    (isSolidTerrainHex(terrain) || isFluidTerrainHex(terrain))
  )
}

/**
 * Land, Ship Walls and Fortified Walls in the order their support settles,
 * lowest first.
 *
 * Land rests only on hexes owned by pieces placed lower, or on ship decks, so
 * it settles at its placement altitude. A Ship Wall interlocks with land that
 * fills its own level, which was placed below that level, and holds land only
 * on its deck, levels higher. A Fortified Wall holds land at its top, seven
 * levels above its placement altitude. Pieces in one step never decide each
 * other's support: the result does not depend on the order inside a step, or
 * on the order of `boardPieces`.
 */
function settlingSteps(boardPieces: BoardPieces): BoardPiece[][] {
  const steps = new Map<
    number,
    { walls: BoardPiece[]; fortifiedWalls: BoardPiece[]; land: BoardPiece[] }
  >()
  const stepAt = (altitude: number) => {
    const existing = steps.get(altitude)
    if (existing) return existing
    const step = { walls: [], fortifiedWalls: [], land: [] }
    steps.set(altitude, step)
    return step
  }
  for (const piece of boardPieces) {
    if (piece.inventoryID === Pieces.shipWall) {
      stepAt(getShipWallLevel(piece)).walls.push(piece)
    } else if (piece.inventoryID === Pieces.fortifiedWall) {
      stepAt(piece.altitude).fortifiedWalls.push(piece)
    } else if (isLandPiece(piece)) {
      stepAt(piece.altitude).land.push(piece)
    }
  }
  return [...steps.entries()]
    .sort(([a], [b]) => a - b)
    .flatMap(([, { walls, fortifiedWalls, land }]) => [
      walls,
      fortifiedWalls,
      land,
    ])
}

/**
 * The derived (never saved) amber set, in board order:
 *
 * - port add-ons missing pillar ports (the Ship Bow stands on its own and is
 *   never listed);
 * - solid and fluid land that nothing holds up. One supported hex is enough;
 * - Ship Walls without three solid land interlocks at either level;
 * - ladder stacks, rope ladders, battlements and road walls that no land
 *   holds (attachedPieceSupport.ts).
 * - obstacles and vertical obstructions without their required support.
 *
 * All but the port add-ons cascade: a hex counts only if it is the table or
 * belongs to a piece that is itself supported.
 *
 * One bottom-up pass settles land and walls (see settlingSteps). Fortified
 * Walls hold land at their top after the wall itself settles. The attached
 * pieces go last: they hang on land, and nothing rests on them.
 * Castle pieces count as supporters of land; a ship deck counts unless its
 * ship is amber. Glyphs and markers are not evaluated here.
 *
 * Strict placement accepts port add-ons, Ship Walls and attached pieces even
 * when this check reports them unsupported.
 */
export function getUnsupportedPieceUIDs(board: {
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  hexMap?: Pick<HexMap, 'shape'>
}): string[] {
  const unsupported = new Set<string>()
  const options: PieceSupportOptions = {
    pillarPortIndex: buildPillarPortIndex(board.boardPieces),
    shipDeckIndex: buildShipDeckIndex(board.boardPieces),
    boardPieceByUID: new Map(
      board.boardPieces.map((piece) => [piece.uid, piece]),
    ),
  }

  const attached: BoardPiece[] = []
  const supportDependencies = new Map<string, Set<string>>()
  const dependentsByProvider = new Map<string, Set<string>>()
  const recordDependencies = (pieceUID: string, providers: Set<string>) => {
    supportDependencies.set(pieceUID, providers)
    for (const providerUID of providers) {
      let dependents = dependentsByProvider.get(providerUID)
      if (!dependents) {
        dependents = new Set()
        dependentsByProvider.set(providerUID, dependents)
      }
      dependents.add(pieceUID)
    }
  }

  for (const piece of board.boardPieces) {
    if (isAttachedPieceID(piece.inventoryID)) attached.push(piece)
    if (
      isPortAddonPieceID(piece.inventoryID) &&
      !getPieceSupport(board, piece, options).supported
    ) {
      unsupported.add(piece.uid)
    }
  }

  const cascade: PieceSupportOptions = {
    ...options,
    isSupportedProvider: (uid) => !unsupported.has(uid),
  }
  for (const step of settlingSteps(board.boardPieces)) {
    for (const piece of step) {
      const dependencies = new Set<string>()
      const support = getPieceSupport(board, piece, {
        ...options,
        isSupportedProvider: (uid) => {
          if (uid) dependencies.add(uid)
          return !unsupported.has(uid)
        },
        isShipWallDeckLandSupported: (_wallUID, landUID) => {
          dependencies.add(landUID)
          return false
        },
      })
      recordDependencies(piece.uid, dependencies)
      if (!support.supported) {
        unsupported.add(piece.uid)
      }
    }
  }

  const landAndWalls = board.boardPieces.filter(
    (piece) => piece.inventoryID === Pieces.shipWall || isLandPiece(piece),
  )
  const shipWallUIDs = new Set(
    landAndWalls
      .filter((piece) => piece.inventoryID === Pieces.shipWall)
      .map((piece) => piece.uid),
  )
  const pending: BoardPiece[] = []
  const queued = new Set<string>()
  const enqueue = (piece: BoardPiece | undefined) => {
    if (!piece || !unsupported.has(piece.uid) || queued.has(piece.uid)) return
    queued.add(piece.uid)
    pending.push(piece)
  }
  for (const piece of landAndWalls) {
    const dependencies = supportDependencies.get(piece.uid)
    if (
      piece.inventoryID === Pieces.shipWall ||
      [...(dependencies ?? [])].some((uid) => shipWallUIDs.has(uid))
    ) {
      enqueue(piece)
    }
  }

  for (let cursor = 0; cursor < pending.length; cursor++) {
    const piece = pending[cursor]
    if (!piece) continue
    queued.delete(piece.uid)
    if (!unsupported.has(piece.uid)) continue
    const dependencies = new Set<string>()
    const isSupportedProvider = (uid: string) => {
      if (uid) dependencies.add(uid)
      return !unsupported.has(uid)
    }
    const support = getPieceSupport(board, piece, {
      ...options,
      isSupportedProvider,
      isShipWallDeckLandSupported: (wallUID, landUID) => {
        if (landUID) dependencies.add(landUID)
        const land = options.boardPieceByUID?.get(landUID)
        if (!land) return false
        return getPieceSupport(board, land, {
          ...options,
          excludedShipDeckUID: wallUID,
          isSupportedProvider,
        }).supported
      },
    })
    recordDependencies(piece.uid, dependencies)
    if (!support.supported) continue
    unsupported.delete(piece.uid)
    for (const dependentUID of dependentsByProvider.get(piece.uid) ?? []) {
      enqueue(options.boardPieceByUID?.get(dependentUID))
    }
  }

  const attachedOptions = {
    isSupportedProvider: cascade.isSupportedProvider,
    ladderIndex: buildLadderIndex(attached),
  }
  for (const piece of attached) {
    const support = getAttachedPieceSupport(board, piece, attachedOptions)
    if (support && !support.supported) unsupported.add(piece.uid)
  }

  for (const piece of board.boardPieces) {
    if (
      isAttachedPieceID(piece.inventoryID) ||
      isPortAddonPieceID(piece.inventoryID) ||
      piece.inventoryID === Pieces.shipWall ||
      piece.inventoryID === Pieces.fortifiedWall ||
      (!piecesSoFar[piece.inventoryID]?.isObstaclePiece &&
        verticalSupportTemplates[piece.inventoryID] === undefined)
    ) {
      continue
    }
    if (!getPieceSupport(board, piece, cascade).supported) {
      unsupported.add(piece.uid)
    }
  }

  return board.boardPieces
    .filter((piece) => unsupported.has(piece.uid))
    .map(({ uid }) => uid)
}
