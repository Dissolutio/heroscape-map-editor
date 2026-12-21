import { describe, expect, it } from 'vitest'
import { getObjectiveMarkerExportWarning } from '../data/objectiveMarkerExportWarning'
import type { BoardPiece } from '../types'
import { Pieces } from '../types'
import type { ObjectiveMarker } from '../data/objectiveMarkers'

const marker = (uid: string, q: number, altitude = 1): ObjectiveMarker => ({
  uid,
  anchor: { q, r: 0, s: -q, altitude },
  size: 1,
  rotation: 0,
  style: 'black',
  content: { kind: 'number', value: 1 },
})

const glyph = (q: number, altitude = 1): BoardPiece => ({
  uid: 'glyph',
  inventoryID: Pieces.glyphPower,
  pieceCoords: { q, r: 0, s: -q },
  altitude,
  rotation: 0,
})

describe('objective marker export overlap warnings', () => {
  it('warns when markers share a hex even at different altitudes', () => {
    expect(
      getObjectiveMarkerExportWarning(
        [marker('first', 0), marker('second', 0, 3)],
        [],
        'PDF',
      ),
    ).toBe(
      '2 objective markers overlap; the PDF shows only one of them. Move one to fix it.',
    )
  })

  it('warns when a marker shares a hex with a glyph at another altitude', () => {
    expect(
      getObjectiveMarkerExportWarning(
        [marker('marker', 0, 3)],
        [glyph(0)],
        'SVG',
      ),
    ).toBe(
      '1 objective marker overlaps a glyph; the SVG shows only one of them. Move one to fix it.',
    )
  })

  it('does not warn when markers and glyphs occupy different spaces', () => {
    expect(
      getObjectiveMarkerExportWarning(
        [marker('first', 0), marker('second', 1)],
        [glyph(2)],
        'PDF',
      ),
    ).toBeNull()
  })
})
