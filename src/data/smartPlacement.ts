import { isPortAddonPieceID } from './portPieces'
import type {
  BoardHexes,
  BoardPieces,
  CubeCoordinate,
  HexMap,
  Piece,
} from '../types'
import { HexTerrain, Pieces } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { HEXGRID_MAX_ALTITUDE } from '../utils/constants'
import { genBoardHexID } from '../utils/map-utils'
import { addPiece } from './addPiece'
import { getTableHex } from './tableHex'
import {
  getPieceFootprintCells,
  isBlockedHexesPieceID,
  isEdgeNodePieceID,
} from './hexGrid/pieceCells'
import { type IgnoredPieceUIDs, toIgnoredPieceUIDSet } from './ignoredPieceUIDs'
import getPieceTemplateCoords from './rotationTransforms'
import { getTemplateTopLevel } from './vertical-obstruction-templates'

export function getSmartPlacementAltitude({
  boardHexes,
  boardPieces = [],
  hexMap,
  piece,
  pieceCoords,
  altitude,
  rotation,
  ignoreUID,
}: {
  boardHexes: BoardHexes
  /**
   * The board's pieces. Only the edges-and-nodes pieces (walls) and the
   * attached pieces (ladders, battlements, ...) are read: a level where the
   * piece would share a wall's edge or node, or a hex one blocks, is not clean.
   */
  boardPieces?: BoardPieces
  hexMap?: Pick<HexMap, 'shape'>
  piece: Piece
  pieceCoords: CubeCoordinate
  altitude: number
  rotation: number
  /** Leave these pieces out, e.g. the group being moved. */
  ignoreUID?: IgnoredPieceUIDs
}): number {
  if (
    piece.isOverlayPiece ||
    isPortAddonPieceID(piece.id) ||
    // Void Mat and Marker are boardPieces-only, always on the table
    piece.terrain === HexTerrain.voidMat ||
    (!piece.isObstaclePiece &&
      !isSolidTerrainHex(piece.terrain) &&
      !isFluidTerrainHex(piece.terrain)) ||
    altitude >= HEXGRID_MAX_ALTITUDE
  ) {
    return altitude
  }
  const footprint = getPieceTemplateCoords({
    clickedHex: pieceCoords,
    rotation,
    template: piece.template,
    isVsTile: false,
  })
  if (footprint.length < 2) {
    const pointerHex = footprint[0]
      ? boardHexes[genBoardHexID({ ...footprint[0], altitude })]
      : undefined
    const isLand =
      isSolidTerrainHex(piece.terrain) || isFluidTerrainHex(piece.terrain)
    if (!isLand || pointerHex?.inventoryID !== Pieces.fortifiedWall) {
      return altitude
    }
  }
  // Probe only these columns, including the full obstacle clearance. Never
  // clone or replay the whole map during pointer movement.
  const localHexes: BoardHexes = {}
  const ignoredUIDs = toIgnoredPieceUIDSet(ignoreUID)
  const walls = boardPieces.filter(
    (boardPiece) =>
      (isEdgeNodePieceID(boardPiece.inventoryID) ||
        isBlockedHexesPieceID(boardPiece.inventoryID)) &&
      !ignoredUIDs.has(boardPiece.uid),
  )
  const landHexes = new Set(
    footprint.map(({ q, r, s }) => `${q},${r},${s}`),
  )
  const fortifiedWallTops = new Set<number>()
  if (isSolidTerrainHex(piece.terrain) || isFluidTerrainHex(piece.terrain)) {
    for (const wall of walls) {
      if (wall.inventoryID !== Pieces.fortifiedWall) continue
      for (const { cell, hexes, top } of getPieceFootprintCells(wall)) {
        if (
          cell.startsWith('edge:') &&
          top === altitude + 1 &&
          hexes.some(({ q, r, s }) => landHexes.has(`${q},${r},${s}`))
        ) {
          fortifiedWallTops.add(top)
        }
      }
    }
  }
  const candidates = new Set([altitude, ...fortifiedWallTops])
  const clearance = Math.max(piece.height, getTemplateTopLevel(piece.id))
  for (const coords of footprint) {
    for (
      let level = altitude;
      level <= HEXGRID_MAX_ALTITUDE + clearance + 1;
      level += 0.5
    ) {
      const id = genBoardHexID({ ...coords, altitude: level })
      const hex =
        boardHexes[id] ??
        (level === 0 && hexMap
          ? getTableHex(hexMap, boardHexes, coords)
          : undefined)
      if (!hex || ignoredUIDs.has(hex.boardPieceUID ?? '')) continue
      localHexes[id] = hex
      if (
        level < HEXGRID_MAX_ALTITUDE &&
        hex.terrain !== HexTerrain.empty &&
        !hex.isVerticalClearanceHex
      ) {
        candidates.add(level)
      }
    }
  }

  for (const candidate of [...candidates].sort((a, b) => a - b)) {
    const args = {
      piece,
      pieceCoords,
      placementAltitude: candidate,
      rotation,
      isVsTile: false,
      boardPieces: walls,
      hexMap,
      conflictBoardHexes: boardHexes,
      conflictBoardPieces: boardPieces,
    }
    // addPiece clones the board hexes before editing them.
    const strict = addPiece({
      ...args,
      boardHexes: localHexes,
    })
    if (strict.error) continue
    // Strict clearance rules allow some overlaps that permissive painting
    // would overwrite. Check the actual paint path as well.
    const painted = addPiece({
      ...args,
      boardHexes: localHexes,
      permissive: true,
    })
    if (!painted.error && !painted.displacedUIDs?.length) return candidate
  }
  // Keep intentional, permissive placement possible when no level fits.
  return altitude
}
