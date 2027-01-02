import { getPieceSizeLabel } from '../controls/pieceSizeLabel'
import { piecesSoFar } from '../data/pieces'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  FootprintPolygons,
  footprint,
  footprintPreviewScale,
} from '../controls/PieceFootprintPreview'
import { arrowBaseAngle, sectorCenters } from '../controls/rotationSectors'
import { Pieces } from '../types'

describe('build dock footprints', () => {
  it('draws every hex of a real footprint at fixed rotation', () => {
    const centers = footprint(Pieces.grass7, 0)
    const markup = renderToStaticMarkup(
      createElement('svg', null, createElement(FootprintPolygons, { centers })),
    )
    expect(markup.match(/<polygon/g)).toHaveLength(7)
  })

  it('gives a bigger piece more of its size button', () => {
    const areaOf = (id: string) => {
      const centers = footprint(id, 0)
      const span = (values: number[]) =>
        Math.max(...values) - Math.min(...values) + 2.16
      const scale = footprintPreviewScale(
        centers.length,
        span(centers.map(({ x }) => x)),
        span(centers.map(({ y }) => y)),
      )
      return centers.length * scale ** 2
    }
    for (const ids of [
      [Pieces.grass1, Pieces.grass2, Pieces.grass3, Pieces.grass7],
      [Pieces.grass7, Pieces.grass24],
      [Pieces.road1, Pieces.road2, Pieces.road5],
    ]) {
      const areas = ids.map(areaOf)
      expect(areas).toEqual([...areas].sort((a, b) => a - b))
      expect(new Set(areas).size).toBe(areas.length)
    }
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

  it('points fortress wall ends and corners the way they connect', () => {
    // West at rotation 0; the arrow and the click areas both use this.
    for (const id of [
      Pieces.castleWallEnd,
      Pieces.castleBaseEnd,
      Pieces.castleWallCorner,
      Pieces.castleBaseCorner,
    ])
      expect(sectorCenters(arrowBaseAngle(id), 6)).toEqual([
        180, 240, 300, 0, 60, 120,
      ])
    expect(arrowBaseAngle(Pieces.castleWallStraight)).toBe(0)
  })
})
