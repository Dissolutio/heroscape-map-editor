import type { BoardPieces } from '../types'
import { HexTerrain } from '../types'
import type { ObjectiveMarker } from './objectiveMarkers'
import { getObjectiveMarkerFootprint } from './objectiveMarkers'
import { piecesSoFar } from './pieces'

type ExportFormat = 'PDF' | 'SVG'

export function getObjectiveMarkerExportWarning(
  objectiveMarkers: readonly ObjectiveMarker[],
  boardPieces: BoardPieces,
  format: ExportFormat,
) {
  const affectedMarkers = new Set<string>()
  let markerGlyphOverlap = false

  for (
    let firstIndex = 0;
    firstIndex < objectiveMarkers.length;
    firstIndex += 1
  ) {
    const first = objectiveMarkers[firstIndex]
    if (!first) continue
    const firstHexes = getObjectiveMarkerFootprint(first)

    for (const second of objectiveMarkers.slice(firstIndex + 1)) {
      if (
        firstHexes.some((firstHex) =>
          getObjectiveMarkerFootprint(second).some(
            (secondHex) =>
              firstHex.q === secondHex.q &&
              firstHex.r === secondHex.r &&
              firstHex.s === secondHex.s,
          ),
        )
      ) {
        affectedMarkers.add(first.uid)
        affectedMarkers.add(second.uid)
      }
    }

    for (const piece of boardPieces) {
      const terrain = piecesSoFar[piece.inventoryID]?.terrain
      if (
        (terrain === HexTerrain.glyphPower ||
          terrain === HexTerrain.glyphTreasure) &&
        firstHexes.some(
          (hex) =>
            hex.q === piece.pieceCoords.q &&
            hex.r === piece.pieceCoords.r &&
            hex.s === piece.pieceCoords.s,
        )
      ) {
        affectedMarkers.add(first.uid)
        markerGlyphOverlap = true
      }
    }
  }

  if (!affectedMarkers.size) return null
  const count = affectedMarkers.size
  const subject = `${count} objective marker${count === 1 ? '' : 's'}`
  const overlap = count === 1 ? 'overlaps' : 'overlap'
  const other = markerGlyphOverlap ? 'a glyph' : 'another objective marker'
  return `${subject} ${overlap}${count === 1 ? ` ${other}` : ''}; the ${format} shows only one of them. Move one to fix it.`
}
