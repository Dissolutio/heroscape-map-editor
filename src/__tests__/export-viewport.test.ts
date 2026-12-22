import { Children, createElement, isValidElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import { PdfMapLevels6PerPage } from '../pdf-map/PdfMap6LevelsPerPage'
import { ReactPdfSvgMapDisplay } from '../pdf-map/ReactPdfSvgMapDisplay'
import { PdfObjectiveMarkerLegend } from '../pdf-map/PdfObjectiveMarkers'
import {
  EXPORT_EXTENT_ERROR,
  getExportBoardHexes,
  getExportViewport,
} from '../pdf-svg-shared/exportViewport'
import useBoundStore from '../store/store'
import SvgMapDisplay from '../svg-map/SvgMapDisplay'
import { type BoardPiece, Pieces } from '../types'
import { SVG_HEX_APOTHEM, SVG_HEX_RADIUS } from '../utils/constants'
import type { BuriedMarksByUID } from '../utils/tileMarks'
import { makeTable } from './helpers/board'

const piece = (q: number, r: number, id = Pieces.grass1): BoardPiece => ({
  uid: `${id}-${q}-${r}`,
  inventoryID: id,
  altitude: 0,
  rotation: 0,
  pieceCoords: { q, r, s: -q - r },
})
const marker: ObjectiveMarker = {
  uid: 'objective',
  anchor: { q: -5, r: -3, s: 8, altitude: 0 },
  size: 2,
  rotation: 1,
  style: 'black',
  content: { kind: 'number', value: 1 },
  name: 'Objective',
}
const originalState = useBoundStore.getState()
const initialState = { ...useBoundStore.getInitialState() }
afterEach(() => {
  useBoundStore.setState(originalState)
  Object.assign(useBoundStore.getInitialState(), initialState)
})

function viewport(
  pieces: BoardPiece[],
  markers: ObjectiveMarker[],
  padding: number,
) {
  const result = getExportViewport(pieces, markers, padding)
  if ('error' in result) throw new Error(result.error)
  return result
}

describe('shared export viewport', () => {
  it.each([0, 1, 3])('pads a negative odd-row piece by %i hexes', (padding) => {
    const result = viewport([piece(-2, -3)], [], padding)
    expect(result.rectangle).toEqual({
      originQ: -4 - padding,
      originR: -3 - padding,
      width: 1 + padding * 2,
      length: 1 + padding * 2,
    })
    expect(result.y).toBe(
      (-3 - padding) * 1.5 * SVG_HEX_RADIUS - SVG_HEX_RADIUS,
    )
    expect(result.x).toBeLessThan(-2 * SVG_HEX_APOTHEM)
  })

  it('uses a single origin hex for an empty map and includes marker footprints', () => {
    expect(viewport([], [], 0).rectangle).toEqual({
      originQ: 0,
      originR: 0,
      width: 1,
      length: 1,
    })
    expect(viewport([], [marker], 0).rectangle).toEqual({
      originQ: -7,
      originR: -3,
      width: 2,
      length: 2,
    })
  })

  it('replaces saved margins with the crop grid without mutating the board', () => {
    const board = makeTable(12)
    const before = structuredClone(board)
    const crop = viewport([piece(1, 1)], [], 1)
    const hexes = getExportBoardHexes(board.boardHexes, crop)
    expect(Object.keys(hexes)).toHaveLength(9)
    expect(board).toEqual(before)
  })

  it('rejects far-apart content before allocating an export grid', () => {
    expect(getExportViewport([piece(0, 0), piece(100_000, 0)], [], 1)).toEqual({
      error: EXPORT_EXTENT_ERROR,
    })
    expect(getExportViewport([piece(0, 0), piece(500, 0)], [], 0)).toEqual({
      error: EXPORT_EXTENT_ERROR,
    })
  })

  it('renders marker-only and empty maps as finite SVG output', () => {
    for (const markers of [[], [marker]]) {
      const state = {
        boardHexes: {},
        boardPieces: [],
        hexMap: { ...initialState.hexMap, objectiveMarkers: markers },
        exportPaddingHexes: 0,
      }
      useBoundStore.setState(state)
      Object.assign(useBoundStore.getInitialState(), state)
      const svg = renderToStaticMarkup(
        createElement(SvgMapDisplay, {
          viewingLevelOverride: 0,
          overlayEnabledOverride: false,
        }),
      )
      expect(svg).not.toContain('Infinity')
      expect(svg).toContain('viewBox=')
      if (markers.length) expect(svg).toContain('objective-marker-overlay')
    }
  })

  it('creates a PDF level for a marker-only map without an overlay page', () => {
    const pdf = PdfMapLevels6PerPage({
      boardHexes: {},
      boardPieces: [],
      objectiveMarkers: [marker],
      isPdfColorBorders: false,
      isShowPdfOverlayLayer: false,
      isShowPdfOverlayOnPlacedLevel: true,
      isShowPdfGridLinesOverSublevels: true,
      isShowPdfLevelLogo: false,
      isShowPdfTileLetters: false,
      isShowPdfBuriedMarks: false,
      buriedMarksByUID: {} as BuriedMarksByUID,
      useLegacyStartZones: false,
      is2DOverlayLevelEnabled: true,
    })
    const pages = Children.toArray(pdf.props.children)[0]
    expect(Children.count(pages)).toBe(1)
  })

  it('shows the export extent error instead of an oversized SVG', () => {
    const state = {
      boardHexes: {},
      boardPieces: [piece(0, 0), piece(500, 0)],
      hexMap: { ...initialState.hexMap, objectiveMarkers: [] },
      exportPaddingHexes: 1,
    }
    useBoundStore.setState(state)
    Object.assign(useBoundStore.getInitialState(), state)
    const output = renderToStaticMarkup(createElement(SvgMapDisplay))
    expect(output).toContain(EXPORT_EXTENT_ERROR)
    expect(output).not.toContain('<svg')
  })

  it('uses the same viewport for SVG levels and every PDF level, including overlays', () => {
    const pieces = [piece(-2, -3), piece(-1, -3, Pieces.roadWall)]
    const hexMap = { ...initialState.hexMap, objectiveMarkers: [marker] }
    const state = {
      boardHexes: {},
      boardPieces: pieces,
      hexMap,
      exportPaddingHexes: 1,
      isShowPdfPieceLegend: false,
      isShowPdfLadderOverlay: false,
    }
    useBoundStore.setState(state)
    Object.assign(useBoundStore.getInitialState(), state)
    const expected = viewport(pieces, [marker], 1)
    for (const viewingLevel of [0, 1, 2]) {
      const svg = renderToStaticMarkup(
        createElement(SvgMapDisplay, { viewingLevelOverride: viewingLevel }),
      )
      const box = svg
        .match(/viewBox="([^"]+)"/)?.[1]
        .split(' ')
        .map(Number)
      expect(box?.slice(0, 3)).toEqual([expected.x, expected.y, expected.width])
      expect(box?.[3]).toBeGreaterThanOrEqual(expected.height)
    }

    const pdf = PdfMapLevels6PerPage({
      boardHexes: {},
      boardPieces: pieces,
      objectiveMarkers: [marker],
      isPdfColorBorders: false,
      isShowPdfOverlayLayer: true,
      isShowPdfOverlayOnPlacedLevel: false,
      isShowPdfGridLinesOverSublevels: true,
      isShowPdfLevelLogo: false,
      isShowPdfTileLetters: false,
      isShowPdfBuriedMarks: false,
      buriedMarksByUID: {} as BuriedMarksByUID,
      useLegacyStartZones: false,
      is2DOverlayLevelEnabled: true,
    })
    const displays: Array<{
      viewport: typeof expected
      chunk?: { isOverlay?: boolean }
    }> = []
    const walk = (node: ReactNode) => {
      if (Array.isArray(node)) {
        node.forEach(walk)
      } else if (isValidElement(node)) {
        if (node.type === ReactPdfSvgMapDisplay) {
          displays.push(node.props)
        } else if (node.type === PdfObjectiveMarkerLegend) {
          return
        } else if (typeof node.type === 'function') {
          walk(
            (node.type as (props: Record<string, unknown>) => ReactNode)(
              node.props,
            ),
          )
        } else {
          Children.forEach(node.props.children, walk)
        }
      }
    }
    walk(pdf)
    expect(displays.length).toBeGreaterThan(1)
    expect(displays.some((display) => display.chunk?.isOverlay)).toBe(true)
    for (const display of displays) expect(display.viewport).toEqual(expected)
  })
})
