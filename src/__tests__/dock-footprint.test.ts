import { getPieceSizeLabel } from '../controls/pieceSizeLabel'
import { piecesSoFar } from '../data/pieces'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  FootprintPolygons,
  footprint,
  footprintPreviewSize,
} from '../controls/PieceFootprintPreview'
import { sectorCenters } from '../controls/rotationSectors'
import { Pieces } from '../types'

describe('build dock footprints', () => {
  it('draws every hex of a real footprint at fixed rotation', () => {
    const centers = footprint(Pieces.grass7, 0)
    const markup = renderToStaticMarkup(
      createElement('svg', null, createElement(FootprintPolygons, { centers })),
    )
    expect(markup.match(/<polygon/g)).toHaveLength(7)
    const sizes = [1, 2, 3, 7, 24].map(footprintPreviewSize)
    expect(
      sizes.every((size, index) => index === 0 || size > sizes[index - 1]),
    ).toBe(true)
    expect(sizes[0]).toBeGreaterThanOrEqual(20)
  })

  it('names shape buttons by size and distinguishes equal-size variants', () => {
    expect(getPieceSizeLabel(7).accessibleName).toBe('7, 7-hex sized piece')
    expect(
      getPieceSizeLabel(2, piecesSoFar[Pieces.tree11]).accessibleName,
    ).toContain('1 hex')
    expect(
      getPieceSizeLabel(2, piecesSoFar[Pieces.tree11]).accessibleName,
    ).not.toBe(getPieceSizeLabel(2, piecesSoFar[Pieces.tree10]).accessibleName)
  })

  it('spreads twelve rotations around the origin and turns them with the camera', () => {
    expect(sectorCenters(0, 12)).toEqual([
      0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330,
    ])
    expect(sectorCenters(30, 6, -90)).toEqual([300, 0, 60, 120, 180, 240])
  })
})
