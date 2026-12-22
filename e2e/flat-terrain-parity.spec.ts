import { expect, type Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { Pieces } from '../src/types'
import { test } from './fixtures'
import {
  changedPixelRatio,
  FLAT_PARITY_BACKGROUND,
  FLAT_PARITY_TOLERANCE,
} from './flat-parity'

const decorationFamilies = [
  Pieces.snow1,
  Pieces.ice1,
  Pieces.road1,
  Pieces.wallWalk1,
  Pieces.toxic1,
  Pieces.toxicWater1,
  Pieces.wood2,
]

const IMAGE_WIDTH = 600
const IMAGE_HEIGHT = 400
const PIXEL_SCALE = 3

test.use({ deviceScaleFactor: PIXEL_SCALE })

const renderPair = async (page: Page, inventoryID: string) =>
  page.evaluate(
    async ({ inventoryID, width, height, background }) => {
      const load = (path: string) => import(/* @vite-ignore */ path)
      const [shapes, converter, pieces, transforms, mapUtils, constants] =
        await Promise.all([
          load('/src/svg-map/SvgMapShapes.tsx'),
          load('/src/flat-tiles/converter.ts'),
          load('/src/data/pieces.ts'),
          load('/src/data/rotationTransforms.ts'),
          load('/src/utils/map-utils.ts'),
          load('/src/utils/constants.ts'),
        ])
      const piece = pieces.piecesSoFar[inventoryID]
      const scale = constants.HEXGRID_HEX_RADIUS / constants.SVG_HEX_RADIUS
      const templateHexes = transforms.default({
        clickedHex: { q: 0, r: 0, s: 0 },
        rotation: 0,
        template: piece.template,
        isVsTile: false,
      }) as Array<{ q: number; r: number; s: number }>
      const uniqueHexes = new Map<string, { q: number; r: number; s: number }>(
        templateHexes.map((hex) => [`${hex.q},${hex.r},${hex.s}`, hex]),
      )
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
            const escaped = `${value}`
              .replace(/&/g, '&amp;')
              .replace(/"/g, '&quot;')
              .replace(/</g, '&lt;')
            return ` ${attributeName}="${escaped}"`
          })
          .join('')
        return `<${type}${attributes}>${renderReactNode(props.children)}</${type}>`
      }

      const sourceArt = [...uniqueHexes.values()]
        .map((hex: { q: number; r: number; s: number }) => {
          const pixel = mapUtils.hexUtilsHexToPixel(hex)
          const isOrigin = hex.q === 0 && hex.r === 0 && hex.s === 0
          const boardHex = {
            ...hex,
            id: `1~${hex.q}~${hex.r}`,
            altitude: 1,
            pieceID: `${hex.q}~${hex.r}~${hex.s}~0~${inventoryID}`,
            inventoryID,
            terrain: piece.terrain,
            pieceRotation: 0,
            isObstacleOrigin: isOrigin,
            isObstacleAuxiliary: !isOrigin,
          }
          return `<g transform="translate(${pixel.x} ${pixel.y})">${renderReactNode(
            shapes.SvgHexDecor({ hex: boardHex }),
          )}</g>`
        })
        .join('')

      const recipe = converter.getFlatTileRecipe(inventoryID)
      const flatArt = recipe.decorations
        .map(({ geometry, color }: { geometry: any; color: string }) => {
          const positions = geometry.getAttribute('position')
          const index = geometry.getIndex()
          const triangleCount = (index?.count ?? positions.count) / 3
          return Array.from({ length: triangleCount }, (_, triangle) => {
            const points = [0, 1, 2].map((corner) => {
              const vertex = index
                ? index.getX(triangle * 3 + corner)
                : triangle * 3 + corner
              return `${positions.getX(vertex) / scale},${positions.getZ(vertex) / scale}`
            })
            return `<polygon points="${points.join(' ')}" fill="${color}" stroke="${color}" stroke-width="0.1"/>`
          }).join('')
        })
        .join('')

      const makeSvg = (id: string, artwork: string) =>
        `<svg id="${id}" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="display:block;position:fixed;left:0;top:0;z-index:2147483647;background:rgb(${background.join(',')})"><rect width="${width}" height="${height}" fill="rgb(${background.join(',')})"/><g transform="translate(${width / 2} ${height / 2})">${artwork}</g></svg>`
      document
        .querySelectorAll('[data-flat-terrain-parity]')
        .forEach((element) => {
          element.remove()
        })
      const before = document.createElement('div')
      before.dataset.flatTerrainParity = 'before'
      before.innerHTML = makeSvg('flat-terrain-before', sourceArt)
      const after = document.createElement('div')
      after.dataset.flatTerrainParity = 'after'
      after.innerHTML = makeSvg('flat-terrain-after', flatArt)
      after.style.visibility = 'hidden'
      document.body.append(before, after)
    },
    {
      inventoryID,
      width: IMAGE_WIDTH,
      height: IMAGE_HEIGHT,
      background: FLAT_PARITY_BACKGROUND,
    },
  )

test('flat terrain decorations match SVG shapes within raster tolerance', async ({
  page,
}) => {
  await page.goto('/flat-preview')
  await expect(page.locator('#root')).not.toBeEmpty()

  for (const inventoryID of decorationFamilies) {
    await renderPair(page, inventoryID)
    const before = await page.locator('#flat-terrain-before').screenshot()
    await page
      .locator('[data-flat-terrain-parity="before"]')
      .evaluate(
        (element) => ((element as HTMLElement).style.visibility = 'hidden'),
      )
    await page
      .locator('[data-flat-terrain-parity="after"]')
      .evaluate(
        (element) => ((element as HTMLElement).style.visibility = 'visible'),
      )
    const after = await page.locator('#flat-terrain-after').screenshot()
    const beforeImage = PNG.sync.read(before)
    const afterImage = PNG.sync.read(after)

    expect(
      changedPixelRatio(beforeImage, afterImage),
      `${inventoryID} decoration changed-pixel ratio`,
    ).toBeLessThanOrEqual(FLAT_PARITY_TOLERANCE)
  }
})
