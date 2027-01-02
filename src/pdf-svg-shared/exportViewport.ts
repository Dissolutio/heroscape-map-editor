import { getContentBounds } from '../data/contentBounds'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import { type BoardHexes, type BoardPiece, HexTerrain } from '../types'
import { SVG_HEX_APOTHEM, SVG_HEX_RADIUS } from '../utils/constants'
import { hexUtilsOddRToCube } from '../utils/hex-utils'
import { genBoardHexID } from '../utils/map-utils'

const MAX_EXPORT_HEXES = 10000
const MAX_EXPORT_SIDE = 200
export const EXPORT_EXTENT_ERROR =
  'Map is too large to export as SVG or PDF. Move content closer together.'

export function getExportViewport(
  pieces: readonly BoardPiece[],
  markers: readonly ObjectiveMarker[],
  padding: number,
) {
  const bounds = getContentBounds(pieces, markers)
  const content = bounds.empty
    ? { originQ: 0, originR: 0, width: 1, length: 1 }
    : bounds.rectangle
  const rectangle = {
    originQ: content.originQ - padding,
    originR: content.originR - padding,
    width: content.width + padding * 2,
    length: content.length + padding * 2,
  }
  if (
    !Number.isInteger(padding) ||
    padding < 0 ||
    padding > 3 ||
    !Number.isSafeInteger(rectangle.originQ) ||
    !Number.isSafeInteger(rectangle.originR) ||
    !Number.isSafeInteger(rectangle.width) ||
    !Number.isSafeInteger(rectangle.length) ||
    rectangle.width < 1 ||
    rectangle.length < 1 ||
    rectangle.width > MAX_EXPORT_SIDE ||
    rectangle.length > MAX_EXPORT_SIDE ||
    !Number.isSafeInteger(rectangle.originQ + rectangle.width) ||
    !Number.isSafeInteger(rectangle.originR + rectangle.length) ||
    rectangle.width * rectangle.length > MAX_EXPORT_HEXES
  ) {
    return { error: EXPORT_EXTENT_ERROR } as const
  }
  const hasEvenRow = rectangle.length > 1 || (rectangle.originR & 1) === 0
  const hasOddRow = rectangle.length > 1 || (rectangle.originR & 1) !== 0
  const x =
    rectangle.originQ * 2 * SVG_HEX_APOTHEM +
    (hasEvenRow ? 0 : SVG_HEX_APOTHEM) -
    SVG_HEX_APOTHEM
  const right =
    (rectangle.originQ + rectangle.width - 1) * 2 * SVG_HEX_APOTHEM +
    (hasOddRow ? SVG_HEX_APOTHEM : 0) +
    SVG_HEX_APOTHEM
  const y = rectangle.originR * 1.5 * SVG_HEX_RADIUS - SVG_HEX_RADIUS
  const bottom =
    (rectangle.originR + rectangle.length - 1) * 1.5 * SVG_HEX_RADIUS +
    SVG_HEX_RADIUS
  return {
    rectangle,
    x,
    y,
    width: right - x,
    height: bottom - y,
  } as const
}

export function getExportBoardHexes(
  boardHexes: BoardHexes,
  viewport: Exclude<ReturnType<typeof getExportViewport>, { error: string }>,
): BoardHexes {
  const result: BoardHexes = {}
  const { originQ, originR, width, length } = viewport.rectangle
  for (let row = originR; row < originR + length; row++) {
    for (let col = originQ; col < originQ + width; col++) {
      const coords = hexUtilsOddRToCube(col, row)
      const id = genBoardHexID({ ...coords, altitude: 0 })
      result[id] = boardHexes[id] ?? {
        ...coords,
        id,
        terrain: HexTerrain.empty,
        altitude: 0,
        pieceID: '',
        inventoryID: '',
        pieceRotation: 0,
        isCap: true,
      }
    }
  }
  for (const hex of Object.values(boardHexes)) {
    if (hex.terrain !== HexTerrain.empty) result[hex.id] = hex
  }
  return result
}
