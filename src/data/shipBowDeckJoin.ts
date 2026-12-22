import type { BoardHexes, BoardPiece, BoardPieces } from '../types'
import { HexTerrain, Pieces } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { HEX_DIRECTIONS, hexUtilsAdd } from '../utils/hex-utils'
import { genBoardHexID } from '../utils/map-utils'
import { getPieceSupport } from './pieceSupport'
import { piecesSoFar } from './pieces'
import { getShipBowRestOffset, SHIP_BOW_FLUID_REST_DROP } from './shipBowRest'
import { getShipDeckHexes, buildShipDeckIndex } from './shipDeck'
import getPieceTemplateCoords from './rotationTransforms'

export type ShipBowDeckJoinBoard = {
  boardPieces: BoardPieces
  boardHexes: BoardHexes
}

const noSupportTerrain = '__ship_bow_no_support__'

function getFootprint(piece: BoardPiece) {
  const definition = piecesSoFar[piece.inventoryID]
  if (!definition) return []
  return getPieceTemplateCoords({
    clickedHex: piece.pieceCoords,
    rotation: piece.rotation,
    template: definition.template,
    isVsTile: false,
  })
}

function isSolidLand(piece: BoardPiece | undefined) {
  return (
    piece !== undefined &&
    isSolidTerrainHex(piecesSoFar[piece.inventoryID]?.terrain ?? '')
  )
}

function getConnectedLand(
  board: ShipBowDeckJoinBoard,
  bow: BoardPiece,
  getPieceByUID: (uid: string) => BoardPiece | undefined,
): BoardPiece[] {
  const deckHexes = getShipDeckHexes(bow)
  const landAltitude = deckHexes.forward.altitude
  const surfaceAltitude = landAltitude + 1
  const queue = [deckHexes.forward, deckHexes.aft]
  const visitedHexes = new Set<string>()
  const visitedPieces = new Set<string>()

  while (queue.length > 0) {
    const coords = queue.pop()
    if (!coords) continue
    const id = genBoardHexID({ ...coords, altitude: surfaceAltitude })
    if (visitedHexes.has(id)) continue
    visitedHexes.add(id)

    const hex = board.boardHexes[id]
    if (!hex || hex.altitude !== surfaceAltitude) continue
    if (!isSolidTerrainHex(hex.terrain)) {
      continue
    }

    const uid = hex.boardPieceUID
    const piece = uid ? getPieceByUID(uid) : undefined
    if (!piece || !isSolidLand(piece) || piece.altitude !== landAltitude) {
      continue
    }
    if (!visitedPieces.has(piece.uid)) {
      visitedPieces.add(piece.uid)
      for (const cell of getFootprint(piece)) {
        queue.push({ ...cell, altitude: surfaceAltitude })
      }
    }
    // Every hex of a tile leads on to its own neighbors.
    for (const direction of Object.values(HEX_DIRECTIONS)) {
      const neighbor = hexUtilsAdd(coords, direction)
      queue.push({ ...neighbor, altitude: surfaceAltitude })
    }
  }

  return [...visitedPieces].flatMap((uid) => {
    const piece = getPieceByUID(uid)
    return piece ? [piece] : []
  })
}

/**
 * Ship Bows on one fluid tile can leave their deck half a level low. Find
 * bows whose deck-connected solid land also has support at its normal height.
 */
export function getShipBowDeckJoins(board: ShipBowDeckJoinBoard): BoardPiece[] {
  if (
    !board.boardPieces.some(({ inventoryID }) => inventoryID === Pieces.shipBow)
  ) {
    return []
  }

  const bows: BoardPiece[] = []
  for (const piece of board.boardPieces) {
    if (
      piece.inventoryID === Pieces.shipBow &&
      getShipBowRestOffset(piece, board.boardHexes) ===
        -SHIP_BOW_FLUID_REST_DROP
    ) {
      bows.push(piece)
    }
  }
  if (bows.length === 0) return []

  let pieceIndex: Map<string, BoardPiece> | undefined
  const pieceCache = new Map<string, BoardPiece>()
  const getPieceByUID = (uid: string) => {
    if (pieceIndex) return pieceIndex.get(uid)
    const cached = pieceCache.get(uid)
    if (cached) return cached
    const piece = board.boardPieces.find((candidate) => candidate.uid === uid)
    if (!piece) return undefined
    pieceCache.set(uid, piece)
    if (pieceCache.size >= 32) {
      pieceIndex = new Map(
        board.boardPieces.map((candidate) => [candidate.uid, candidate]),
      )
      return pieceIndex.get(uid)
    }
    return piece
  }
  const lowBowUIDs = new Set(bows.map(({ uid }) => uid))
  const shipDeckIndex = buildShipDeckIndex(board.boardPieces)
  const supportResults = new Map<string, boolean>()
  const resolving = new Set<string>()

  const hasNormalSupport = (piece: BoardPiece): boolean => {
    const savedResult = supportResults.get(piece.uid)
    if (savedResult !== undefined) return savedResult
    if (resolving.has(piece.uid)) return false
    resolving.add(piece.uid)

    const footprint = getFootprint(piece)
    const supportHexes: BoardHexes = {}
    for (const coords of footprint) {
      const id = genBoardHexID({ ...coords, altitude: piece.altitude })
      const hex = board.boardHexes[id]
      if (!hex) continue
      supportHexes[id] =
        hex.terrain === HexTerrain.empty && piece.altitude !== 0
          ? { ...hex, terrain: noSupportTerrain }
          : hex
    }
    const result = getPieceSupport(
      { boardHexes: supportHexes, boardPieces: board.boardPieces },
      piece,
      {
        shipDeckIndex,
        isSupportedProvider: (uid) => {
          if (lowBowUIDs.has(uid)) return false
          const provider = getPieceByUID(uid)
          if (!provider) return true
          const terrain = piecesSoFar[provider.inventoryID]?.terrain ?? ''
          return isSolidTerrainHex(terrain) || isFluidTerrainHex(terrain)
            ? hasNormalSupport(provider)
            : true
        },
      },
    ).supported

    resolving.delete(piece.uid)
    supportResults.set(piece.uid, result)
    return result
  }

  // The search starts on the deck, so any land it finds includes a half-level
  // low side. Land held at its normal height anywhere in it makes the join,
  // even when it is the same tile that rests on the deck.
  return bows.filter((bow) =>
    getConnectedLand(board, bow, getPieceByUID).some(hasNormalSupport),
  )
}
