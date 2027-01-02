import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { buildupJsonFileMap } from '../data/buildupMap'
import { PieceKeyShape } from '../pdf-map/PdfPieceLegend'
import { getPieceKeyModel } from '../pdf-svg-shared/pieceKey'
import useBoundStore from '../store/store'
import SvgMapDisplay from '../svg-map/SvgMapDisplay'
import { SvgPieceKeyShape } from '../svg-map/SvgPieceKey'
import { type BoardPiece, Pieces } from '../types'
import { hexUtilsHexToPixel } from '../utils/map-utils'
import { makeRectangleScenario } from '../utils/map-gen'

const original = useBoundStore.getState()
const originalServer = { ...useBoundStore.getInitialState() }

afterEach(() => {
  useBoundStore.setState(original)
  Object.assign(useBoundStore.getInitialState(), originalServer)
})

const at = (
  inventoryID: string,
  altitude: number,
  q = 5,
  r = 2,
): BoardPiece => ({
  uid: `${inventoryID}-${q}`,
  inventoryID,
  altitude,
  rotation: 0,
  pieceCoords: { q, r, s: -q - r },
})

const build = (pieces: BoardPiece[]) =>
  buildupJsonFileMap(
    pieces,
    makeRectangleScenario({ mapName: 'Castle', width: 12, length: 6 }).hexMap,
  )

describe('SVG export', () => {
  it('draws a wall walk over the wall and base it stands on', () => {
    const board = build([
      at(Pieces.castleBaseStraight, 0),
      at(Pieces.castleWallStraight, 1),
      at(Pieces.wallWalk1, 10),
    ])
    const state = {
      boardHexes: board.boardHexes,
      boardPieces: board.boardPieces,
      viewingLevel: 11,
      isShowPdfPieceLegend: false,
    }
    useBoundStore.setState(state)
    Object.assign(useBoundStore.getInitialState(), state)

    const { x, y } = hexUtilsHexToPixel({ q: 5, r: 2, s: -7 })
    const symbols = renderToStaticMarkup(createElement(SvgMapDisplay))
      .split(`translate(${x}, ${y})`)
      .slice(1)
    // Table hex, wall, base, then the wall walk on top of them all.
    expect(symbols).toHaveLength(4)
    expect(symbols[3]).toContain('#DEDEDE')
    expect(symbols[3]).not.toContain('<text')
  })
})

describe('piece key', () => {
  it.each([
    [Pieces.glyphPower, '?'],
    [Pieces.glyphTreasure, '?'],
  ])('draws glyph %s in the SVG and the PDF', (inventoryID, letter) => {
    const board = build([at(Pieces.grass1, 0), at(inventoryID, 1)])
    const entry = getPieceKeyModel(board.boardPieces, board.boardHexes, true)
      .specialGroups.find((group) => group.id === 'glyph')
      ?.entries.find((candidate) => candidate.inventoryID === inventoryID)
    if (!entry) throw new Error('No glyph entry in the piece key')

    const svg = renderToStaticMarkup(SvgPieceKeyShape(entry, 0, 0, 1, 'glyph'))
    expect(svg).toContain('<polygon')
    expect(svg).toContain(`>${letter}</text>`)
    const pdf = renderToStaticMarkup(
      createElement(PieceKeyShape, {
        entry,
        useTerrainBorderColor: true,
        scale: 1,
      }),
    )
    expect(pdf).toMatch(/polygon/i)
  })
})
