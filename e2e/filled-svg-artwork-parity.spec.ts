import { expect, type Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { Pieces } from '../src/types'
import { test } from './fixtures'

const artworkPieceIDs = [
  Pieces.hive,
  Pieces.ruins2,
  Pieces.ruins3,
  Pieces.marvel,
  Pieces.marvelBroken,
  Pieces.marvelNoUpper,
  Pieces.marvelNoUpperBroken,
  Pieces.battlement,
  Pieces.ladder,
  Pieces.castleBaseCorner,
  Pieces.castleBaseStraight,
  Pieces.castleBaseEnd,
  Pieces.castleWallCorner,
  Pieces.castleWallStraight,
  Pieces.castleWallEnd,
  Pieces.castleArch,
  Pieces.castleArchNoDoor,
]

const PANEL_WIDTH = 360
const PANEL_HEIGHT = 320
const GRID_COLUMNS = 4
// Edge antialiasing differs slightly between a stroke and a filled shape, and
// covers a large share of a thin piece's pixels. Comparing at 3x makes real
// shape differences stand out from it.
const PIXEL_SCALE = 3

test.use({ deviceScaleFactor: PIXEL_SCALE })

const renderSvgPair = async (
  page: Page,
  rotation: number,
  isSubLevel: boolean,
) =>
  page.evaluate(
    async ({
      pieceIDs,
      rotation,
      isSubLevel,
      panelWidth,
      panelHeight,
      columns,
    }) => {
      const load = (path: string) => import(/* @vite-ignore */ path)
      const [shapes, geometry, constants, colors, hexColors, hiveArtwork] =
        await Promise.all([
          load('/src/svg-map/SvgMapShapes.tsx'),
          load('/src/pdf-svg-shared/hexPolygonPoints.tsx'),
          load('/src/utils/constants.ts'),
          load('/src/world/maphex/hexColors.ts'),
          load('/src/svg-map/getSvgHexColors.ts'),
          load('/src/svg-map/svg-hive.ts'),
        ])
      const { SVG_BORDER_WIDTH, SVG_HEX_RADIUS, OPACITY_SUBLEVEL } = constants
      const SVG_WIDTH = panelWidth * columns
      const SVG_HEIGHT = panelHeight * Math.ceil(pieceIDs.length / columns)
      const CELL_WIDTH = panelWidth
      const CELL_HEIGHT = panelHeight
      const scale = 0.4
      const terrainByPiece: Record<string, string> = {
        [pieceIDs[0]]: 'hive',
        [pieceIDs[1]]: 'ruin',
        [pieceIDs[2]]: 'ruin',
        [pieceIDs[3]]: 'marvelRuin',
        [pieceIDs[4]]: 'marvelRuin',
        [pieceIDs[5]]: 'marvelRuin',
        [pieceIDs[6]]: 'marvelRuin',
        [pieceIDs[7]]: 'battlement',
        [pieceIDs[8]]: 'ladder',
        [pieceIDs[9]]: 'castleBase',
        [pieceIDs[10]]: 'castleBase',
        [pieceIDs[11]]: 'castleBase',
        [pieceIDs[12]]: 'castleWall',
        [pieceIDs[13]]: 'castleWall',
        [pieceIDs[14]]: 'castleWall',
        [pieceIDs[15]]: 'castleWall',
        [pieceIDs[16]]: 'castleWall',
      }
      const sharedShapeForPiece = (pieceID: string) => {
        if (pieceID === pieceIDs[9] || pieceID === pieceIDs[12]) {
          return 'SvgCastleCorner'
        }
        if (pieceID === pieceIDs[10] || pieceID === pieceIDs[13]) {
          return 'SvgCastleStraight'
        }
        if (pieceID === pieceIDs[11] || pieceID === pieceIDs[14]) {
          return 'SvgCastleEnd'
        }
        return null
      }
      const componentForPiece = (pieceID: string) => {
        if (pieceID === pieceIDs[0]) return 'SvgHive6'
        if (pieceID === pieceIDs[1]) return 'SvgRuins2'
        if (pieceID === pieceIDs[2]) return 'SvgRuins3'
        if (pieceIDs.slice(3, 7).includes(pieceID)) return 'SvgMarvelRuin'
        if (pieceID === pieceIDs[7]) return 'SvgBattlement'
        if (pieceID === pieceIDs[8]) return 'SvgLadder'
        if (pieceID === pieceIDs[9] || pieceID === pieceIDs[12]) {
          return 'SvgCastleCorner'
        }
        if (pieceID === pieceIDs[10] || pieceID === pieceIDs[13]) {
          return 'SvgCastleStraight'
        }
        if (pieceID === pieceIDs[11] || pieceID === pieceIDs[14]) {
          return 'SvgCastleEnd'
        }
        return 'SvgCastleArch'
      }
      const centerOffset = (pieceID: string) => {
        if (pieceID === pieceIDs[0]) return { x: 216.5, y: 75 }
        if (pieceID === pieceIDs[1]) return { x: 173.2, y: 25 }
        if (pieceID === pieceIDs[2]) return { x: 259.8, y: 25 }
        if (pieceIDs.slice(3, 7).includes(pieceID)) {
          return { x: 216.5, y: 50 }
        }
        if (pieceID === pieceIDs[15] || pieceID === pieceIDs[16]) {
          return { x: 259.8, y: 0 }
        }
        return { x: 0, y: 0 }
      }
      const renderComponent = (name: string, props: Record<string, unknown>) =>
        renderReactNode(shapes[name](props))
      const renderReactNode = (node: any): string => {
        if (node == null || typeof node === 'boolean') return ''
        if (typeof node === 'string' || typeof node === 'number') {
          return `${node}`
        }
        if (Array.isArray(node)) return node.map(renderReactNode).join('')

        const { type, props } = node
        if (typeof type === 'function') {
          return renderReactNode(type(props))
        }
        if (typeof type === 'symbol') {
          return renderReactNode(props.children)
        }
        const attributes = Object.entries(props)
          .filter(
            ([name, value]) =>
              value != null &&
              typeof value !== 'boolean' &&
              !['children', 'key', 'ref'].includes(name),
          )
          .map(([name, value]) => {
            const attributeName = name.replace(
              /[A-Z]/g,
              (letter) => `-${letter.toLowerCase()}`,
            )
            const attributeValue =
              name === 'style'
                ? Object.entries(value as Record<string, string | number>)
                    .map(([styleName, styleValue]) => {
                      const cssName = styleName.replace(
                        /[A-Z]/g,
                        (letter) => `-${letter.toLowerCase()}`,
                      )
                      const cssValue =
                        typeof styleValue === 'number' &&
                        !['fontWeight', 'lineHeight', 'opacity'].includes(
                          styleName,
                        )
                          ? `${styleValue}px`
                          : styleValue
                      return `${cssName}:${cssValue}`
                    })
                    .join(';')
                : value
            const escaped = `${attributeValue}`
              .replace(/&/g, '&amp;')
              .replace(/"/g, '&quot;')
              .replace(/</g, '&lt;')
            return ` ${attributeName}="${escaped}"`
          })
          .join('')
        return `<${type}${attributes}>${renderReactNode(props.children)}</${type}>`
      }
      const svgElement = (id: string, contents: string[]) => {
        const svg = document.createElementNS(
          'http://www.w3.org/2000/svg',
          'svg',
        )
        svg.setAttribute('id', id)
        svg.setAttribute('data-svg-comparison', '')
        svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
        svg.setAttribute('width', `${SVG_WIDTH}`)
        svg.setAttribute('height', `${SVG_HEIGHT}`)
        svg.setAttribute('viewBox', `0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`)
        svg.setAttribute(
          'style',
          'display:block;position:fixed;left:0;top:0;z-index:2147483647;background:white',
        )
        svg.innerHTML = `<rect width="${SVG_WIDTH}" height="${SVG_HEIGHT}" fill="white"/>${contents.join('')}`
        return svg
      }
      const renderArtwork = (pieceID: string, side: 'before' | 'after') => {
        const terrain = terrainByPiece[pieceID]
        const hex = {
          // A board-hex-shaped object also needs its encoded piece ID
          // (altitude~q~r~rotation~inventoryID) for the colour helpers.
          pieceID: `0~0~0~${rotation}~${pieceID}`,
          inventoryID: pieceID,
          terrain,
          pieceRotation: rotation,
          isObstacleOrigin: true,
        }
        const props = { hex, piece: hex, isSubLevel }
        let markup: string
        if (side === 'after') {
          markup = renderComponent(componentForPiece(pieceID), props)
        } else if (pieceID === pieceIDs[0]) {
          const { points } =
            geometry.get6HexSvgPolygonPointsAt00(SVG_HEX_RADIUS)
          const { points: outlinePoints } =
            geometry.get6HexOutlineSvgPolygonPoints(
              SVG_HEX_RADIUS,
              constants.SVG_TREE_JUNGLE_OUTCROP_BORDER_WIDTH,
            )
          const fill = hexColors.getSvgHexFillColor(hex)
          const border = hexColors.getSvgHexBorderColor(hex, true)
          const opacity = isSubLevel ? OPACITY_SUBLEVEL : 1
          const blobTransform = `translate(${-2 * constants.SVG_HEX_APOTHEM},${-SVG_HEX_RADIUS})`
          const blobPath = hiveArtwork.svgHiveBlobD
          const ellipses = [
            [9.4113, 82.45652, 16.650465, 10.742236, SVG_BORDER_WIDTH / 4],
            [12.63397, 101.25543, 14.502019, 8.5937881, SVG_BORDER_WIDTH / 4],
            [49.15758, 77.35397, 25.244253, 12.622127, SVG_BORDER_WIDTH / 2.8],
            [49.96326, 98.30132, 23.901474, 8.3252325, SVG_BORDER_WIDTH / 3.6],
          ]
          markup = `${
            isSubLevel ? `<polygon points="${points}" fill="white"/>` : ''
          }<polygon points="${points}" fill="${fill}" opacity="${opacity}"/><polygon points="${outlinePoints}" fill="${border}" opacity="${opacity}"/>${
            isSubLevel
              ? `<path d="${blobPath}" fill="white" stroke="white" stroke-width="${SVG_BORDER_WIDTH / 2.4}" transform="${blobTransform}" opacity="${opacity}"/>`
              : ''
          }<path d="${blobPath}" fill="${fill}" stroke="black" stroke-width="${SVG_BORDER_WIDTH / 2.4}" transform="${blobTransform}" opacity="${opacity}"/>${ellipses
            .map(
              ([cx, cy, rx, ry, strokeWidth]) =>
                `${
                  isSubLevel
                    ? `<ellipse fill="transparent" stroke="white" stroke-width="${strokeWidth}" opacity="1" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`
                    : ''
                }<ellipse fill="${fill}" stroke="black" stroke-width="${strokeWidth}" opacity="${opacity}" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>`,
            )
            .join('')}`
        } else if (sharedShapeForPiece(pieceID)) {
          // Castle wall polygons were unchanged by the fill update.
          markup = renderComponent(sharedShapeForPiece(pieceID)!, props)
        } else if (pieceID === pieceIDs[1] || pieceID === pieceIDs[2]) {
          const path =
            pieceID === pieceIDs[1]
              ? geometry.getRuins2SvgPolygonPoints(SVG_HEX_RADIUS, 0).path
              : geometry.getRuins3SvgPolygonPoints(SVG_HEX_RADIUS, 0).path
          const fill = hexColors.getSvgHexFillColor(hex)
          const strokeWidth = SVG_HEX_RADIUS / 5
          markup = `${
            isSubLevel
              ? `<path d="${path}" fill="none" stroke="white" stroke-width="${strokeWidth}"/>`
              : ''
          }<path d="${path}" fill="none" stroke="${fill}" stroke-width="${strokeWidth}" opacity="${isSubLevel ? OPACITY_SUBLEVEL : 1}"/>`
        } else if (pieceIDs.slice(3, 7).includes(pieceID)) {
          const path = geometry.getMarvelRuinsShapeSvgPath(SVG_HEX_RADIUS).path
          const fill = isSubLevel
            ? hexColors.getSvgHexSubLevelFillColor(hex)
            : hexColors.getSvgHexFillColor(hex)
          const strokeWidth = 2 * SVG_BORDER_WIDTH
          markup = `${
            isSubLevel
              ? `<path d="${path}" fill="none" stroke="white" stroke-width="${strokeWidth}"/>`
              : ''
          }<path d="${path}" fill="none" stroke="${fill}" stroke-width="${strokeWidth}" opacity="${isSubLevel ? OPACITY_SUBLEVEL : 1}"/>`
        } else if (pieceID === pieceIDs[7]) {
          const { points } = geometry.getBattlementSvgPolygonPoints(
            SVG_HEX_RADIUS,
            0,
          )
          const fill = isSubLevel
            ? hexColors.getSvgHexSubLevelFillColor(hex)
            : hexColors.getSvgHexFillColor(hex)
          const border = isSubLevel
            ? colors.svgSubLevelColors.battlementBorder
            : colors.svgColors.battlementBorder
          markup = `<polygon points="${points}" fill="${fill}" stroke="${border}" stroke-width="${SVG_BORDER_WIDTH / 2}"/>`
        } else if (pieceID === pieceIDs[8]) {
          const { points } = geometry.getLadderSvgPolygonPoints(
            SVG_HEX_RADIUS,
            0,
          )
          const fill = hexColors.getSvgHexFillColor(hex)
          markup = `${
            isSubLevel ? `<polygon points="${points}" fill="white"/>` : ''
          }<polygon points="${points}" fill="${fill}" stroke="black" stroke-width="${SVG_BORDER_WIDTH / 4}" opacity="${isSubLevel ? OPACITY_SUBLEVEL : 1}"/>`
        } else {
          const { points } = geometry.getCastleArchShapeSvgPolygonPoints(
            SVG_HEX_RADIUS,
            SVG_BORDER_WIDTH,
          )
          const straight = renderComponent('SvgCastleArchStraight3', props)
          const angle = rotation * 60
          const flipped = angle === 180 || angle === 120 || angle === 240
          const textColor = isSubLevel
            ? colors.svgSubLevelColors.jungleText
            : colors.svgColors.jungleText
          const textX = flipped
            ? -2 * constants.SVG_HEX_APOTHEM
            : 2 * constants.SVG_HEX_APOTHEM
          markup = `<g transform="rotate(${angle})">${straight}${
            isSubLevel ? `<polygon points="${points}" fill="white"/>` : ''
          }<polygon points="${points}" fill="${colors.svgColors.castleInterior}" stroke="${colors.svgColors.castleInterior}" stroke-width="${SVG_BORDER_WIDTH / 4}" opacity="${isSubLevel ? OPACITY_SUBLEVEL : 1}"/><g transform="rotate(${flipped ? -180 : 0})"><text fill="${textColor}" font-size="${0.93 * SVG_HEX_RADIUS}" font-family="Inter, Arial, Helvetica, sans-serif" font-weight="600" text-anchor="middle" dy="0.35em" x="${textX}">D O O R</text></g></g>`
        }
        const offset = centerOffset(pieceID)
        const wrapsRotation =
          pieceID !== pieceIDs[15] && pieceID !== pieceIDs[16]
        const rotated = wrapsRotation
          ? `<g transform="rotate(${rotation * 60})">${markup}</g>`
          : markup
        const index = pieceIDs.indexOf(pieceID)
        const column = index % columns
        const row = Math.floor(index / columns)
        return `<g transform="translate(${column * CELL_WIDTH + CELL_WIDTH / 2} ${row * CELL_HEIGHT + CELL_HEIGHT / 2})"><g transform="scale(${scale}) translate(${-offset.x} ${-offset.y})">${rotated}</g></g>`
      }
      document.querySelectorAll('[data-svg-comparison]').forEach((element) => {
        element.remove()
      })
      const before = svgElement(
        'before-artwork',
        pieceIDs.map((pieceID) => renderArtwork(pieceID, 'before')),
      )
      const after = svgElement(
        'after-artwork',
        pieceIDs.map((pieceID) => renderArtwork(pieceID, 'after')),
      )
      after.style.visibility = 'hidden'
      document.body.append(before, after)
    },
    {
      pieceIDs: artworkPieceIDs,
      rotation,
      isSubLevel,
      panelWidth: PANEL_WIDTH,
      panelHeight: PANEL_HEIGHT,
      columns: GRID_COLUMNS,
    },
  )

/**
 * Whether a pixel's colour also occurs in the other image within one device
 * pixel (a third of an SVG pixel). Browsers antialias a stroke's edge and a
 * filled shape's edge differently, which moves an edge by less than that.
 */
const isNearby = (source: PNG, other: PNG, x: number, y: number) => {
  const offset = (y * source.width + x) * 4
  for (let channel = 0; channel < 3; channel += 1) {
    let min = 255
    let max = 0
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const nx = Math.min(Math.max(x + dx, 0), other.width - 1)
        const ny = Math.min(Math.max(y + dy, 0), other.height - 1)
        const value = other.data[(ny * other.width + nx) * 4 + channel]
        min = Math.min(min, value)
        max = Math.max(max, value)
      }
    }
    const value = source.data[offset + channel]
    if (value < min - 16 || value > max + 16) return false
  }
  return true
}

const measurePixelDifference = (
  before: PNG,
  after: PNG,
  column: number,
  row: number,
) => {
  expect(after.width).toBe(before.width)
  expect(after.height).toBe(before.height)

  const panelWidth = PANEL_WIDTH * PIXEL_SCALE
  const panelHeight = PANEL_HEIGHT * PIXEL_SCALE
  let artworkPixels = 0
  let changedPixels = 0
  let totalChannelDifference = 0
  for (let y = row * panelHeight; y < (row + 1) * panelHeight; y += 1) {
    for (let x = column * panelWidth; x < (column + 1) * panelWidth; x += 1) {
      const offset = (y * before.width + x) * 4
      const beforeIsArtwork =
        before.data[offset] < 248 ||
        before.data[offset + 1] < 248 ||
        before.data[offset + 2] < 248
      const afterIsArtwork =
        after.data[offset] < 248 ||
        after.data[offset + 1] < 248 ||
        after.data[offset + 2] < 248
      if (!beforeIsArtwork && !afterIsArtwork) continue
      artworkPixels += 1
      totalChannelDifference +=
        Math.abs(before.data[offset] - after.data[offset]) +
        Math.abs(before.data[offset + 1] - after.data[offset + 1]) +
        Math.abs(before.data[offset + 2] - after.data[offset + 2])
      if (!isNearby(before, after, x, y) || !isNearby(after, before, x, y)) {
        changedPixels += 1
      }
    }
  }
  return {
    changedPixelRatio: changedPixels / artworkPixels,
    averageChannelDifference: totalChannelDifference / (artworkPixels * 3),
  }
}

test('filled SVG artwork matches the original stroke renderer', async ({
  page,
}) => {
  test.setTimeout(180_000)
  // The comparison only needs the app's modules. An unknown route serves them
  // without the 3D map redrawing behind every screenshot.
  await page.goto('/svg-artwork-parity')
  await expect(page.locator('#root')).not.toBeEmpty()

  for (const isSubLevel of [false, true]) {
    for (let rotation = 0; rotation < 6; rotation += 1) {
      await renderSvgPair(page, rotation, isSubLevel)
      const before = await page.locator('#before-artwork').screenshot()
      await page
        .locator('#before-artwork')
        .evaluate((svg) => ((svg as SVGElement).style.visibility = 'hidden'))
      await page
        .locator('#after-artwork')
        .evaluate((svg) => ((svg as SVGElement).style.visibility = 'visible'))
      const after = await page.locator('#after-artwork').screenshot()
      const beforeImage = PNG.sync.read(before)
      const afterImage = PNG.sync.read(after)

      for (let index = 0; index < artworkPieceIDs.length; index += 1) {
        const difference = measurePixelDifference(
          beforeImage,
          afterImage,
          index % GRID_COLUMNS,
          Math.floor(index / GRID_COLUMNS),
        )
        const caseName = `${artworkPieceIDs[index]}, rotation ${rotation}, sublevel=${isSubLevel}`
        expect(
          difference.changedPixelRatio,
          `changed pixels for ${caseName}`,
        ).toBeLessThanOrEqual(0.03)
        expect(
          difference.averageChannelDifference,
          `mean channel difference for ${caseName}`,
        ).toBeLessThanOrEqual(2.5)
      }
    }
  }
})
