import { expect } from '@playwright/test'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { PNG } from 'pngjs'
import { createServer, type ViteDevServer } from 'vite'
import { HexTerrain, Pieces } from '../src/types'
import { test } from './fixtures'
import {
  changedPixelRatio,
  FLAT_PARITY_BACKGROUND,
  FLAT_PARITY_TOLERANCE,
} from './flat-parity'

const PANEL_WIDTH = 180
const PANEL_HEIGHT = 150
const PIECES_PER_BATCH = 4
const PIXEL_SCALE = 3

test.use({ deviceScaleFactor: PIXEL_SCALE })

type RenderedPair = {
  inventoryID: string
  rotation: number
  coverage: 'full' | 'partial' | 'none'
  missing: string[]
  sourceArt: string
  flatArt: string
  extraFootprintArt: string
  scale: number
}

type RenderModules = {
  pieces: any
  addPiece: any
  converter: any
  mapUtils: any
  constants: any
  hexShapes: any
  SvgMapHex: any
  SvgMapBoardPiece: any
  SvgMapShapeSettingsContext: any
}

let server: ViteDevServer
let modules: RenderModules

test.beforeEach(async () => {
  const { workerIndex } = test.info()
  server = await createServer({
    cacheDir: `/tmp/flat-catalogue-parity-vite-cache-${workerIndex}`,
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    ssr: { noExternal: ['lodash', 'papaparse'] },
    plugins: [
      {
        name: 'flat-parity-ssr-stubs',
        enforce: 'pre',
        resolveId(source) {
          if (source === 'lodash') return '\0flat-parity-lodash'
          if (source === 'papaparse') return '\0flat-parity-papaparse'
          return null
        },
        load(id) {
          if (id === '\0flat-parity-lodash') {
            return 'export const clone = (value) => structuredClone(value)'
          }
          if (id === '\0flat-parity-papaparse') {
            return 'export const parse = () => ({ data: [] })'
          }
          return null
        },
      },
    ],
    server: { middlewareMode: true },
  })
  const [
    pieces,
    addPiece,
    converter,
    mapUtils,
    constants,
    hexShapes,
    mapHex,
    boardPieceView,
    shapeSettings,
  ] = await Promise.all([
    server.ssrLoadModule('/src/data/pieces.ts'),
    server.ssrLoadModule('/src/data/addPiece.ts'),
    server.ssrLoadModule('/src/flat-tiles/converter.ts'),
    server.ssrLoadModule('/src/utils/map-utils.ts'),
    server.ssrLoadModule('/src/utils/constants.ts'),
    server.ssrLoadModule('/src/pdf-svg-shared/hexPolygonPoints.tsx'),
    server.ssrLoadModule('/src/svg-map/SvgMapHex.tsx'),
    server.ssrLoadModule('/src/svg-map/SvgMapBoardPiece.tsx'),
    server.ssrLoadModule('/src/svg-map/SvgMapShapes.tsx'),
  ])
  modules = {
    pieces,
    addPiece,
    converter,
    mapUtils,
    constants,
    hexShapes,
    SvgMapHex: mapHex.SvgMapHex,
    SvgMapBoardPiece: boardPieceView.SvgMapBoardPiece,
    SvgMapShapeSettingsContext: shapeSettings.SvgMapShapeSettingsContext,
  }
})

test.afterEach(async () => {
  await server?.close()
})

const renderPairs = (inventoryIDs: string[]): RenderedPair[] => {
  const {
    pieces,
    addPiece,
    converter,
    mapUtils,
    constants,
    hexShapes,
    SvgMapHex,
    SvgMapBoardPiece,
    SvgMapShapeSettingsContext,
  } = modules
  const rotations = [0, 1]
  const scaleToSvg = constants.HEXGRID_HEX_RADIUS / constants.SVG_HEX_RADIUS
  const toSvgPolygon = (corners: Array<{ x: number; y: number }>) =>
    corners.map(({ x, y }) => `${x},${y}`).join(' ')
  const geometryMarkup = (geometry: any, color: string) => {
    const positions = geometry.getAttribute('position')
    const index = geometry.getIndex()
    const triangleCount = (index?.count ?? positions.count) / 3
    const points = new Map<string, string>()
    const edges = new Map<string, { from: string; to: string; count: number }>()
    const pointKey = (vertex: number) => {
      const x = positions.getX(vertex) / scaleToSvg
      const y = positions.getZ(vertex) / scaleToSvg
      const key = `${x.toFixed(5)},${y.toFixed(5)}`
      points.set(key, `${x},${y}`)
      return key
    }
    for (let triangle = 0; triangle < triangleCount; triangle += 1) {
      const vertices = [0, 1, 2].map((corner) => {
        const vertex = index
          ? index.getX(triangle * 3 + corner)
          : triangle * 3 + corner
        return pointKey(vertex)
      })
      for (let corner = 0; corner < 3; corner += 1) {
        const from = vertices[corner]
        const to = vertices[(corner + 1) % 3]
        const key = from < to ? `${from}|${to}` : `${to}|${from}`
        const edge = edges.get(key)
        if (edge) edge.count += 1
        else edges.set(key, { from, to, count: 1 })
      }
    }

    const boundary = [...edges.values()].filter(({ count }) => count === 1)
    const adjacency = new Map<string, number[]>()
    for (const [edgeIndex, edge] of boundary.entries()) {
      const connected = adjacency.get(edge.from) ?? []
      connected.push(edgeIndex)
      adjacency.set(edge.from, connected)
    }
    const pending = new Set(boundary.map((_, edgeIndex) => edgeIndex))
    const paths: string[] = []
    while (pending.size) {
      const firstIndex = pending.values().next().value as number
      const first = boundary[firstIndex]
      const loop = [first.from]
      let current = first.to
      pending.delete(firstIndex)
      while (current !== loop[0]) {
        loop.push(current)
        const nextIndex = adjacency
          .get(current)
          ?.find((edgeIndex) => pending.has(edgeIndex))
        if (nextIndex === undefined) break
        pending.delete(nextIndex)
        current = boundary[nextIndex].to
      }
      if (current === loop[0] && loop.length >= 3) {
        paths.push(
          `M${points.get(loop[0])}L${loop
            .slice(1)
            .map((key) => points.get(key))
            .join('L')}Z`,
        )
      }
    }
    return `<path d="${paths.join('')}" fill="${color}" fill-rule="evenodd"/>`
  }

  const makeSource = (
    inventoryID: string,
    cells: any[],
    boardPiece: any,
    genericCapColor: string,
  ) => {
    const isPieceKeyPreview =
      inventoryID === Pieces.voidMat || inventoryID === Pieces.voidMarker
    const piece = pieces.piecesSoFar[inventoryID]
    const isGlyph =
      piece?.terrain === HexTerrain.glyphPower ||
      piece?.terrain === HexTerrain.glyphTreasure
    const glyphHex = isGlyph
      ? {
          id: mapUtils.genBoardHexID({
            ...boardPiece.pieceCoords,
            altitude: boardPiece.altitude + 1,
          }),
          ...boardPiece.pieceCoords,
          altitude: boardPiece.altitude + 1,
          pieceID: mapUtils.genPieceID(
            mapUtils.genBoardHexID({
              ...boardPiece.pieceCoords,
              altitude: boardPiece.altitude + 1,
            }),
            inventoryID,
            boardPiece.rotation,
          ),
          boardPieceUID: boardPiece.uid,
          terrain: piece.terrain,
          pieceRotation: boardPiece.rotation,
        }
      : undefined
    const children = cells.length
      ? cells.map((hex) =>
          React.createElement(SvgMapHex, {
            key: hex.id,
            hex: { ...hex, altitude: 0 },
            buriedMarksByUID: new Map(),
            viewingLevel: 1,
            overlayLevel: 1,
            isVisible: true,
            isSubLevel: false,
            isPieceKeyPreview,
            useTerrainBorderColor: true,
          }),
        )
      : glyphHex
        ? [
            React.createElement(SvgMapHex, {
              key: inventoryID,
              hex: glyphHex,
              buriedMarksByUID: new Map(),
              viewingLevel: 100,
              overlayLevel: 100,
              isVisible: true,
              isSubLevel: false,
              isPieceKeyPreview: true,
              useTerrainBorderColor: true,
            }),
          ]
        : [
            React.createElement(SvgMapBoardPiece, {
              key: inventoryID,
              piece: mapUtils.boardPieceToDecodedPieceID(boardPiece),
              viewingLevel: 1,
              overlayLevel: 1,
              isPieceKeyPreview,
              useTerrainBorderColor: true,
            }),
          ]
    const markup = renderToStaticMarkup(
      React.createElement(
        SvgMapShapeSettingsContext.Provider,
        {
          value: {
            genericSolidCapColor: genericCapColor,
            genericFluidCapColor: genericCapColor,
            useLegacyStartZones: false,
          },
        },
        React.createElement(React.Fragment, null, ...children),
      ),
    )
    return markup
  }

  const result: RenderedPair[] = []
  for (const inventoryID of inventoryIDs) {
    const piece = pieces.piecesSoFar[inventoryID]
    const recipe = converter.getFlatTileRecipe(inventoryID)
    const coverage = converter.getFlatTileCoverage(inventoryID)
    if (!piece || !recipe) {
      result.push({
        inventoryID,
        rotation: 0,
        coverage: coverage?.coverage ?? 'none',
        missing: coverage?.missing ?? ['No converter recipe'],
        sourceArt: '',
        flatArt: '',
        extraFootprintArt: '',
        scale: 1,
      })
      continue
    }
    for (const rotation of rotations) {
      const uid = `flat-parity-${inventoryID}-${rotation}`
      const placement = addPiece.addPiece({
        piece,
        boardHexes: {},
        boardPieces: [],
        pieceCoords: { q: 0, r: 0, s: 0 },
        placementAltitude: 0,
        rotation,
        isVsTile: false,
        uid,
        permissive: true,
      })
      const cells = Object.values(placement.newBoardHexes).filter(
        (hex: any) => hex.boardPieceUID === uid,
      )
      const boardPiece = placement.newBoardPieces.find(
        (candidate: any) => candidate.uid === uid,
      ) ?? {
        uid,
        inventoryID,
        altitude: 0,
        rotation,
        pieceCoords: { q: 0, r: 0, s: 0 },
      }
      const sourceArt = makeSource(
        inventoryID,
        cells as any[],
        boardPiece,
        recipe.fillColor,
      )
      const rotatingFlatParts = [
        recipe.fillGeometry &&
          geometryMarkup(recipe.fillGeometry, recipe.fillColor),
        recipe.borderGeometry &&
          geometryMarkup(recipe.borderGeometry, recipe.borderColor),
        ...recipe.decorations
          .filter(({ rotatesWithPiece }: any) => rotatesWithPiece !== false)
          .map(({ geometry, color }: any) => geometryMarkup(geometry, color)),
      ].filter(Boolean)
      const stationaryFlatParts = recipe.decorations
        .filter(({ rotatesWithPiece }: any) => rotatesWithPiece === false)
        .map(({ geometry, color }: any) => geometryMarkup(geometry, color))
      const flatArt = `<g transform="rotate(${rotation * 60})">${rotatingFlatParts.join('')}</g>${stationaryFlatParts.join('')}`
      const genericHex = hexShapes.getHexagonSvgPolygonPointsAt00(
        constants.SVG_HEX_RADIUS,
      )
      const genericOutline = hexShapes.get1HexOutlineSvgPolygonPoints(
        constants.SVG_HEX_RADIUS,
        constants.SVG_BORDER_WIDTH,
      )
      const extraFootprintArt = `<polygon points="${toSvgPolygon(genericHex.corners)}" fill="${recipe.fillColor}"/><polygon points="${toSvgPolygon(genericOutline.corners)}" fill="${recipe.borderColor}"/>`
      let maxExtent = constants.SVG_HEX_RADIUS
      for (const hex of cells as any[]) {
        const { x, y } = mapUtils.hexUtilsHexToPixel(hex)
        maxExtent = Math.max(maxExtent, Math.abs(x), Math.abs(y))
      }
      const geometries = [
        recipe.fillGeometry,
        recipe.borderGeometry,
        ...recipe.decorations.map(({ geometry }: any) => geometry),
      ].filter(Boolean)
      for (const geometry of geometries) {
        const position = geometry.getAttribute('position')
        for (let index = 0; index < position.count; index += 1) {
          maxExtent = Math.max(
            maxExtent,
            Math.abs(position.getX(index) / scaleToSvg),
            Math.abs(position.getZ(index) / scaleToSvg),
          )
        }
      }
      result.push({
        inventoryID,
        rotation,
        coverage: coverage.coverage,
        missing: coverage.missing,
        sourceArt,
        flatArt,
        extraFootprintArt,
        scale: Math.min(PANEL_WIDTH * 0.19, PANEL_HEIGHT * 0.31) / maxExtent,
      })
    }
  }

  return result
}

const makeAtlas = (
  pairs: RenderedPair[],
  includeExtraFootprintFor?: string,
) => {
  const width = PANEL_WIDTH * 4
  const height = PANEL_HEIGHT * (pairs.length / 2)
  const background = `rgb(${FLAT_PARITY_BACKGROUND.join(',')})`
  const inventoryIDs = [...new Set(pairs.map(({ inventoryID }) => inventoryID))]
  const artwork = pairs
    .map((pair) => {
      const pieceIndex = inventoryIDs.indexOf(pair.inventoryID)
      const x = pair.rotation * PANEL_WIDTH * 2
      const y = pieceIndex * PANEL_HEIGHT
      const scale = pair.scale
      const translate = (column: number, content: string) =>
        `<g transform="translate(${x + column * PANEL_WIDTH + PANEL_WIDTH / 2} ${y + PANEL_HEIGHT / 2}) scale(${scale})">${content}</g>`
      const badFlat =
        pair.inventoryID === includeExtraFootprintFor && pair.rotation === 0
          ? `${pair.flatArt}${pair.extraFootprintArt}`
          : pair.flatArt
      return [
        translate(0, pair.sourceArt),
        translate(1, pair.rotation === 0 ? badFlat : pair.flatArt),
      ].join('')
    })
    .join('')
  return `<svg id="flat-catalogue-parity" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block;position:fixed;left:0;top:0;z-index:2147483647;background:${background}"><style>text { display: none }</style><rect width="${width}" height="${height}" fill="${background}"/>${artwork}</svg>`
}

const cropPanel = (
  image: PNG,
  panelX: number,
  panelY: number,
  scale: number,
) => {
  const width = PANEL_WIDTH * scale
  const height = PANEL_HEIGHT * scale
  const cropped = new PNG({ width, height })
  PNG.bitblt(
    image,
    cropped,
    panelX * scale,
    panelY * scale,
    width,
    height,
    0,
    0,
  )
  return cropped
}

test('every full catalogue piece matches its real SVG artwork at rotations 0 and 1', async ({
  page,
}) => {
  test.setTimeout(300_000)
  await page.goto('/svg-artwork-parity')
  await expect(page.locator('#root')).not.toBeEmpty()
  await page.goto('about:blank')
  const requestedIDs = process.env.FLAT_CATALOGUE_PARITY_IDS?.split(',')
    .map((inventoryID) => inventoryID.trim())
    .filter(Boolean)
  const inventoryIDs = requestedIDs?.length
    ? requestedIDs
    : Object.keys(modules.pieces.piecesSoFar).sort((a, b) => a.localeCompare(b))
  const coverage = modules.converter.getFlatTileCatalogueCoverage()
  const coverageByID = new Map<
    string,
    { coverage: 'full' | 'partial' | 'none'; missing: string[] }
  >(coverage.map((entry: any) => [entry.inventoryID, entry]))
  const partialIDs = inventoryIDs.filter(
    (inventoryID) => coverageByID.get(inventoryID)?.coverage === 'partial',
  )
  for (const inventoryID of partialIDs) {
    const entry = coverageByID.get(inventoryID)
    expect(
      entry?.missing.length,
      `${inventoryID} partial reason`,
    ).toBeGreaterThan(0)
  }
  for (const inventoryID of inventoryIDs) {
    expect(
      coverageByID.get(inventoryID)?.coverage,
      `${inventoryID} must be full or have a reported partial reason`,
    ).not.toBe('none')
  }

  const parityFailures: string[] = []
  for (let start = 0; start < inventoryIDs.length; start += PIECES_PER_BATCH) {
    const batchIDs = inventoryIDs.slice(start, start + PIECES_PER_BATCH)
    const pairs = renderPairs(batchIDs)
    const fullPairs = pairs.filter((pair) => pair.coverage === 'full')
    const fullInventoryIDs = [
      ...new Set(fullPairs.map(({ inventoryID }) => inventoryID)),
    ]
    if (fullPairs.length === 0) continue
    await page.evaluate((markup) => {
      document
        .querySelectorAll('[data-flat-catalogue-parity]')
        .forEach((element) => {
          element.remove()
        })
      const container = document.createElement('div')
      container.dataset.flatCatalogueParity = 'true'
      container.innerHTML = markup
      document.body.append(container)
    }, makeAtlas(fullPairs))
    const screenshot = await page
      .locator('#flat-catalogue-parity')
      .screenshot({ path: `/tmp/flat-catalogue-parity-${start}.png` })
    const atlas = PNG.sync.read(screenshot)

    for (const pair of fullPairs) {
      expect(pair.sourceArt, `${pair.inventoryID} SVG artwork`).toMatch(
        /<(?:path|polygon|circle|rect|ellipse|line)\b/,
      )
      expect(pair.flatArt, `${pair.inventoryID} flat geometry`).not.toBe('')
      const source = cropPanel(
        atlas,
        pair.rotation * 2 * PANEL_WIDTH,
        fullInventoryIDs.indexOf(pair.inventoryID) * PANEL_HEIGHT,
        PIXEL_SCALE,
      )
      const flat = cropPanel(
        atlas,
        (pair.rotation * 2 + 1) * PANEL_WIDTH,
        fullInventoryIDs.indexOf(pair.inventoryID) * PANEL_HEIGHT,
        PIXEL_SCALE,
      )

      const ratio = changedPixelRatio(source, flat)
      if (ratio > FLAT_PARITY_TOLERANCE) {
        parityFailures.push(
          `${pair.inventoryID} rotation ${pair.rotation}: ${ratio}`,
        )
      }
    }
  }
  expect(parityFailures, 'full-catalogue parity mismatches').toEqual([])
})

test('the catalogue parity comparison rejects a restored Laur wall footprint', async ({
  page,
}) => {
  await page.goto('/svg-artwork-parity')
  const pair = renderPairs([Pieces.laurWallShort])
  await page.evaluate(
    (markup) => {
      const container = document.createElement('div')
      container.dataset.flatCatalogueParity = 'true'
      container.innerHTML = markup
      document.body.append(container)
    },
    makeAtlas(pair, Pieces.laurWallShort),
  )
  const atlas = PNG.sync.read(
    await page.locator('#flat-catalogue-parity').screenshot(),
  )
  const source = cropPanel(atlas, 0, 0, PIXEL_SCALE)
  const flatWithWrongFootprint = cropPanel(atlas, PANEL_WIDTH, 0, PIXEL_SCALE)
  expect(
    changedPixelRatio(source, flatWithWrongFootprint),
    'restored Laur wall footprint must exceed the parity tolerance',
  ).toBeGreaterThan(FLAT_PARITY_TOLERANCE)
})
