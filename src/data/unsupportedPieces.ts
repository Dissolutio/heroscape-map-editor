import type { BoardHexes, BoardPiece, BoardPieces } from '../types'
import { Pieces } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { buildPillarPortIndex } from './laurAddonSupport'
import { getPieceSupport, type PieceSupportOptions } from './pieceSupport'
import { piecesSoFar } from './pieces'
import { isPortAddonPieceID } from './portPieces'
import { buildShipDeckIndex } from './shipDeck'

/** Solid and fluid land, generic land and wall walk included. */
const isLandPiece = (piece: BoardPiece) => {
  const terrain = piecesSoFar[piece.inventoryID]?.terrain
  return (
    terrain !== undefined &&
    (isSolidTerrainHex(terrain) || isFluidTerrainHex(terrain))
  )
}

/**
 * Land grouped by placement altitude, lowest first. Land rests only on hexes
 * owned by pieces placed lower, so pieces at one altitude never decide each
 * other's support: the result does not depend on the order inside a group,
 * or on the order of `boardPieces`.
 */
function landByAltitude(boardPieces: BoardPieces): BoardPiece[][] {
  const groups = new Map<number, BoardPiece[]>()
  for (const piece of boardPieces) {
    if (!isLandPiece(piece)) continue
    const group = groups.get(piece.altitude)
    if (group) group.push(piece)
    else groups.set(piece.altitude, [piece])
  }
  return [...groups.keys()]
    .sort((a, b) => a - b)
    .map((altitude) => groups.get(altitude) ?? [])
}

/**
 * The derived (never saved) amber set, in board order:
 *
 * - port add-ons missing pillar ports, and Ship Walls whose interlocks are not
 *   on solid land (both checked directly, as before; the Ship Bow stands on
 *   its own and is never listed);
 * - solid and fluid land that nothing holds up, with cascade: a hex under a
 *   land piece counts only if it is the table or belongs to a piece that is
 *   itself supported. One supported hex is enough.
 *
 * Land rests on hexes at its own placement altitude, which only pieces placed
 * lower can own, so one bottom-up pass settles every land piece. Castle
 * pieces count as supporters; a ship deck counts unless its ship is amber.
 * Glyphs, obstacles, edge pieces and markers are not evaluated here.
 *
 * Port add-ons and Ship Walls stay accepted by strict placement even when
 * this check reports them unsupported.
 */
export function getUnsupportedPieceUIDs(board: {
  boardHexes: BoardHexes
  boardPieces: BoardPieces
}): string[] {
  const unsupported = new Set<string>()
  const options: PieceSupportOptions = {
    pillarPortIndex: buildPillarPortIndex(board.boardPieces),
    shipDeckIndex: buildShipDeckIndex(board.boardPieces),
  }

  for (const piece of board.boardPieces) {
    const isDirectFamily =
      isPortAddonPieceID(piece.inventoryID) ||
      piece.inventoryID === Pieces.shipWall
    if (isDirectFamily && !getPieceSupport(board, piece, options).supported) {
      unsupported.add(piece.uid)
    }
  }

  const cascade: PieceSupportOptions = {
    ...options,
    isSupportedProvider: (uid) => !unsupported.has(uid),
  }
  for (const level of landByAltitude(board.boardPieces)) {
    for (const piece of level) {
      if (!getPieceSupport(board, piece, cascade).supported) {
        unsupported.add(piece.uid)
      }
    }
  }

  return board.boardPieces
    .filter((piece) => unsupported.has(piece.uid))
    .map(({ uid }) => uid)
}
