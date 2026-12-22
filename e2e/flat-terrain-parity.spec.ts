import { expect, type Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { Pieces } from '../src/types'
import { test } from './fixtures'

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
const CHANGED_PIXEL_TOLERANCE = 0.06
const PARITY_BACKGROUND = [17, 31, 47]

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
      background: PARITY_BACKGROUND,
    },
  )

const nearbyMatch = (source: PNG, other: PNG, x: number, y: number) => {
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

const changedPixelRatio = (before: PNG, after: PNG) => {
  let artworkPixels = 0
  let changedPixels = 0
  for (let y = 0; y < before.height; y += 1) {
    for (let x = 0; x < before.width; x += 1) {
      const offset = (y * before.width + x) * 4
      const isArtwork = [before, after].some((image) =>
        [0, 1, 2].some(
          (channel) =>
            Math.abs(
              image.data[offset + channel] - PARITY_BACKGROUND[channel],
            ) > 16,
        ),
      )
      if (!isArtwork) continue
      artworkPixels += 1
      if (
        !nearbyMatch(before, after, x, y) ||
        !nearbyMatch(after, before, x, y)
      ) {
        changedPixels += 1
      }
    }
  }
  return changedPixels / artworkPixels
}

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
    ).toBeLessThanOrEqual(CHANGED_PIXEL_TOLERANCE)
  }
})
