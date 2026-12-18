import { describe, expect, it } from 'vitest'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import { getOverlayPageLayers } from '../pdf-svg-shared/overlayStack'
import { type BoardPiece, Pieces } from '../types'

const at = { q: 0, r: 0, s: 0 }

const piece = (
  uid: string,
  inventoryID: string,
  altitude: number,
  coords = at,
): BoardPiece => ({
  uid,
  inventoryID,
  altitude,
  rotation: 0,
  pieceCoords: coords,
})

const marker = (uid: string, altitude: number): ObjectiveMarker => ({
  uid,
  anchor: { ...at, altitude },
  size: 1,
  rotation: 0,
  style: 'black',
  content: { kind: 'number', value: 1 },
})

const pageUIDs = (pieces: BoardPiece[], markers: ObjectiveMarker[] = []) =>
  getOverlayPageLayers(pieces, markers).map((page) => ({
    current: [...page.currentUIDs].sort(),
    subLevel: [...page.subLevelUIDs].sort(),
  }))

describe('overlay stack pages', () => {
  it('colors only the higher start zone as current on page two', () => {
    expect(
      pageUIDs([
        piece('zone-bottom', Pieces.startZone1, 0),
        piece('zone-top', Pieces.startZone2, 1),
      ]),
    ).toEqual([
      { current: ['zone-bottom'], subLevel: ['zone-top'] },
      { current: ['zone-top'], subLevel: ['zone-bottom'] },
    ])
  })

  it('shows a lower start zone beneath an objective marker', () => {
    expect(
      pageUIDs([piece('zone', Pieces.startZone1, 0)], [marker('marker', 1)]),
    ).toEqual([
      { current: ['zone'], subLevel: ['marker'] },
      { current: ['marker'], subLevel: ['zone'] },
    ])
  })

  it('shows an objective marker beneath a higher start zone', () => {
    expect(
      pageUIDs([piece('zone', Pieces.startZone1, 1)], [marker('marker', 0)]),
    ).toEqual([
      { current: ['marker'], subLevel: ['zone'] },
      { current: ['zone'], subLevel: ['marker'] },
    ])
  })

  it('creates a page for each level of a three-overlay stack', () => {
    expect(
      pageUIDs([
        piece('bottom', Pieces.startZone1, 0),
        piece('middle', Pieces.startZone2, 1),
        piece('top', Pieces.startZone3, 2),
      ]),
    ).toEqual([
      { current: ['bottom'], subLevel: ['middle', 'top'] },
      { current: ['middle'], subLevel: ['bottom', 'top'] },
      { current: ['top'], subLevel: ['bottom', 'middle'] },
    ])
  })

  it('stacks glyphs and objective markers together', () => {
    expect(
      pageUIDs([piece('glyph', Pieces.glyphPower, 0)], [marker('marker', 1)]),
    ).toEqual([
      { current: ['glyph'], subLevel: ['marker'] },
      { current: ['marker'], subLevel: ['glyph'] },
    ])
  })

  it('keeps a single unstacked overlay as one current-color page', () => {
    expect(pageUIDs([piece('zone', Pieces.startZone1, 0)])).toEqual([
      { current: ['zone'], subLevel: [] },
    ])
    expect(getOverlayPageLayers([], [])).toEqual([
      {
        currentUIDs: new Set(),
        subLevelUIDs: new Set(),
        stackedUIDs: new Set(),
      },
    ])
    expect(
      getOverlayPageLayers([
        piece('zone-bottom', Pieces.startZone1, 0),
        piece('zone-top', Pieces.startZone2, 1),
      ])[0].stackedUIDs,
    ).toEqual(new Set(['zone-bottom', 'zone-top']))
  })
})
