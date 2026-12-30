import {
  type BoardHex,
  type BoardHexes,
  type BoardPiece,
  HexTerrain,
  Pieces,
} from '../types'
import { genBoardHexID } from '../utils/map-utils'
import { piecesSoFar } from './pieces'
import getPieceTemplateCoords from './rotationTransforms'

export function getBirdsEyeGridHexes(
  boardHexes: BoardHexes,
  displayedLevels: ReadonlyMap<string, number>,
  viewingLevel: number,
  includeEmptyTable: boolean,
  flatPieces: readonly BoardPiece[] = [],
) {
  if (!Number.isFinite(viewingLevel)) return []

  const surfaces = new Map<string, { hex: BoardHexes[string]; level: number }>()
  const addSurface = (hex: BoardHex) => {
    if (hex.isVerticalClearanceHex) return

    const isEmptyTableHex =
      hex.terrain === HexTerrain.empty &&
      hex.altitude === 0 &&
      !hex.boardPieceUID
    if (isEmptyTableHex && !includeEmptyTable) return

    const level = isEmptyTableHex
      ? 0
      : displayedLevels.get(hex.boardPieceUID ?? '')
    if (level === undefined || level > viewingLevel) return

    const coordinate = `${hex.q},${hex.r}`
    const previous = surfaces.get(coordinate)
    if (
      !previous ||
      level > previous.level ||
      (level === previous.level && hex.altitude > previous.hex.altitude)
    ) {
      surfaces.set(coordinate, { hex, level })
    }
  }

  for (const hex of Object.values(boardHexes)) addSurface(hex)

  // Road walls and other edge pieces are stored separately from board hexes.
  for (const piece of flatPieces) {
    const definition = piecesSoFar[piece.inventoryID]
    if (
      piece.inventoryID !== Pieces.roadWall &&
      definition?.terrain !== HexTerrain.battlement &&
      definition?.terrain !== HexTerrain.laurWallAddon
    )
      continue
    const altitude = piece.altitude + 1
    for (const coords of getPieceTemplateCoords({
      clickedHex: piece.pieceCoords,
      rotation: piece.rotation,
      template: definition.template,
      isVsTile: false,
    })) {
      addSurface({
        ...coords,
        altitude,
        id: genBoardHexID({ ...coords, altitude }),
        pieceID: piece.uid,
        boardPieceUID: piece.uid,
        inventoryID: piece.inventoryID,
        terrain: definition.terrain,
        pieceRotation: piece.rotation,
      })
    }
  }

  // Bare table has no other outline in 2D, so it is gridded at every level.
  return [...surfaces.values()]
    .filter(
      ({ hex, level }) =>
        hex.terrain === HexTerrain.empty || viewingLevel - level > 1,
    )
    .map(({ hex }) => hex)
}
