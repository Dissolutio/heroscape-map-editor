import { HexTerrain, type BoardPiece } from '../types'
import { getOverlayLevel } from './overlayLevels'
import { piecesSoFar } from './pieces'
import { isVoidMatPieceID } from './voidMat'

export const START_ZONES_HIDDEN_MESSAGE =
  'Start zones are hidden. Turn them on in Settings, 2D / 3D.'
export const GLYPHS_HIDDEN_MESSAGE =
  'Glyphs are hidden. Turn them on in Settings, 2D / 3D.'

export function isStartZoneBoardPiece(
  piece: Pick<BoardPiece, 'inventoryID'> | null | undefined,
) {
  return piecesSoFar[piece?.inventoryID ?? '']?.terrain === HexTerrain.startZone
}

export function isGlyphBoardPiece(
  piece: Pick<BoardPiece, 'inventoryID'> | null | undefined,
) {
  const terrain = piecesSoFar[piece?.inventoryID ?? '']?.terrain
  return (
    terrain === HexTerrain.glyphPower || terrain === HexTerrain.glyphTreasure
  )
}

export function isPlacedPieceVisibleAtLevel(
  piece: Pick<BoardPiece, 'inventoryID' | 'altitude'>,
  viewingLevel: number,
) {
  const level = isVoidMatPieceID(piece.inventoryID)
    ? piece.altitude
    : isStartZoneBoardPiece(piece) || isGlyphBoardPiece(piece)
      ? getOverlayLevel(piece.altitude)
      : piece.altitude + 1
  return level <= viewingLevel
}

export function shouldRenderPlacedPiece(
  piece: Pick<BoardPiece, 'inventoryID'>,
  isShowStartZones: boolean,
  isShowGlyphs = true,
) {
  return (
    (isShowStartZones || !isStartZoneBoardPiece(piece)) &&
    (isShowGlyphs || !isGlyphBoardPiece(piece))
  )
}

export function filterVisiblePieceIDs(
  selectedPieceIDs: readonly string[],
  boardPieces: readonly BoardPiece[],
  isShowStartZones: boolean,
  isShowGlyphs = true,
) {
  if (isShowStartZones && isShowGlyphs) return [...selectedPieceIDs]

  const hiddenPieceUIDs = new Set(
    boardPieces
      .filter(
        (piece) =>
          (!isShowStartZones && isStartZoneBoardPiece(piece)) ||
          (!isShowGlyphs && isGlyphBoardPiece(piece)),
      )
      .map((piece) => piece.uid),
  )
  return selectedPieceIDs.filter((uid) => !hiddenPieceUIDs.has(uid))
}
