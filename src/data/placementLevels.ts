import type { BoardPiece, CubeCoordinate, Piece } from '../types'
import { HexTerrain } from '../types'
import {
  getLandAltitudeIncrement,
  getShipPlacementAltitude,
  isFluidTerrainHex,
  isSettledOnFluid,
  isShipPieceID,
  isSolidTerrainHex,
} from '../utils/board-utils'
import { HEXGRID_MAX_ALTITUDE } from '../utils/constants'
import { genBoardHexID } from '../utils/map-utils'
import type { IgnoredPieceUIDs } from './ignoredPieceUIDs'
import { toIgnoredPieceUIDSet } from './ignoredPieceUIDs'
import type { PlacementBoard } from './placement'
import getPieceTemplateCoords from './rotationTransforms'
import { getShipDeckHexIDs } from './shipDeck'
import { getOverlayAltitudeForLevel, getOverlayLevel } from './overlayLevels'
import { getPieceSupport } from './pieceSupport'
import { rebuildBoardStateFromPieces } from './rebuildBoardState'

const isOverlay = (piece: Piece) =>
  piece.terrain === HexTerrain.startZone ||
  piece.terrain === HexTerrain.glyphPower ||
  piece.terrain === HexTerrain.glyphTreasure

/** Displayed level at a proposed placement, using the same support rules as addPiece. */
export function getDisplayedLevelAtPlacement(
  piece: Piece,
  coords: CubeCoordinate,
  rotation: number,
  altitude: number,
  board: PlacementBoard,
  ignoreUID?: IgnoredPieceUIDs,
): number {
  if (piece.terrain === HexTerrain.voidMat) return altitude
  if (isOverlay(piece)) return getOverlayLevel(altitude)
  if (isShipPieceID(piece.id)) return getShipPlacementAltitude(altitude) + 1
  if (!isSolidTerrainHex(piece.terrain) && !isFluidTerrainHex(piece.terrain)) {
    return altitude + 1
  }
  const ignored = toIgnoredPieceUIDSet(ignoreUID)
  const footprint = getPieceTemplateCoords({
    clickedHex: coords,
    rotation,
    template: piece.template,
    isVsTile: false,
  })
  const ids = footprint.map((hex) => genBoardHexID({ ...hex, altitude }))
  const under = ids.map((id) => {
    const hex = board.boardHexes[id]
    return hex && !ignored.has(hex.boardPieceUID ?? '') ? hex : undefined
  })
  const deckIDs = getShipDeckHexIDs(
    board.boardPieces.filter((bp) => !ignored.has(bp.uid)),
  )
  const onFluid = isSettledOnFluid(under) && !ids.some((id) => deckIDs.has(id))
  return altitude + getLandAltitudeIncrement(piece.terrain, onFluid, altitude)
}

/** The visible/working level of an existing piece, not its stored base altitude. */
export function getPieceDisplayedLevel(
  piece: Piece,
  boardPiece: BoardPiece,
  board: PlacementBoard,
): number {
  if (isSolidTerrainHex(piece.terrain) || isFluidTerrainHex(piece.terrain)) {
    const surfaces = Object.values(board.boardHexes).filter(
      (hex) =>
        hex.boardPieceUID === boardPiece.uid && !hex.isVerticalClearanceHex,
    )
    if (surfaces.length) return Math.max(...surfaces.map((hex) => hex.altitude))
    // Later conflicts may have replaced both this surface and its fluid
    // support. Recover the support from the canonical replay prefix.
    const index = board.boardPieces.findIndex((bp) => bp.uid === boardPiece.uid)
    if (index >= 0) {
      const prior = rebuildBoardStateFromPieces(
        board.boardPieces.slice(0, index),
        board.boardHexes,
      )
      return getDisplayedLevelAtPlacement(
        piece,
        boardPiece.pieceCoords,
        boardPiece.rotation,
        boardPiece.altitude,
        prior,
      )
    }
  }
  return getDisplayedLevelAtPlacement(
    piece,
    boardPiece.pieceCoords,
    boardPiece.rotation,
    boardPiece.altitude,
    board,
    boardPiece.uid,
  )
}

/**
 * Invert the placement surface calculation. The one exception to "exactly that
 * level" is a fluid tile settling half a level (see isAtRequestedLevel).
 */
export function getPlacementAltitudeForDisplayedLevel(
  piece: Piece,
  coords: CubeCoordinate,
  rotation: number,
  displayedLevel: number,
  board: PlacementBoard,
  ignoreUID?: IgnoredPieceUIDs,
): number | null {
  if (
    !Number.isFinite(displayedLevel) ||
    displayedLevel < 0 ||
    displayedLevel > HEXGRID_MAX_ALTITUDE ||
    !Number.isInteger(displayedLevel * 2)
  )
    return null
  if (piece.terrain === HexTerrain.voidMat) {
    return displayedLevel === 0 ? 0 : null
  }
  if (isOverlay(piece)) {
    return getOverlayAltitudeForLevel(displayedLevel, coords, board.boardHexes)
  }
  const candidates = [displayedLevel - 1, displayedLevel - 0.5]
  const ignored = toIgnoredPieceUIDSet(ignoreUID)
  const supportBoard = ignored.size
    ? {
        boardHexes: Object.fromEntries(
          Object.entries(board.boardHexes).filter(
            ([, hex]) => !ignored.has(hex.boardPieceUID ?? ''),
          ),
        ),
        boardPieces: board.boardPieces.filter((bp) => !ignored.has(bp.uid)),
      }
    : board
  let unsupportedCandidate: number | null = null
  for (const altitude of candidates) {
    if (altitude < 0) continue
    if (
      getDisplayedLevelAtPlacement(
        piece,
        coords,
        rotation,
        altitude,
        board,
        ignoreUID,
      ) === displayedLevel
    ) {
      if (
        getPieceSupport(supportBoard, {
          inventoryID: piece.id,
          pieceCoords: coords,
          rotation,
          altitude,
        }).supported
      )
        return altitude
      unsupportedCandidate ??= altitude
    }
  }
  if (unsupportedCandidate !== null || displayedLevel < 1) {
    return unsupportedCandidate
  }
  // Nothing gives this level exactly: a fluid tile may drop onto fluid instead.
  const dropped = getDisplayedLevelAtPlacement(
    piece,
    coords,
    rotation,
    displayedLevel - 1,
    board,
    ignoreUID,
  )
  return isAtRequestedLevel(piece, dropped, displayedLevel)
    ? displayedLevel - 1
    : null
}

/**
 * Whether a placement that ends up on `level` answers a request for
 * `requested`. Fluid on fluid rises only half a level, so a fluid tile may end
 * up half a level below it.
 */
export function isAtRequestedLevel(
  piece: Piece,
  level: number,
  requested: number,
): boolean {
  return (
    level === requested ||
    (isFluidTerrainHex(piece.terrain) && level === requested - 0.5)
  )
}
