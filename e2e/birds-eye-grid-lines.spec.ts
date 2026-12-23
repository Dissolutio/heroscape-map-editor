import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import { mapUrl, saveEvidence, test, waitForAppReady, expect } from './fixtures'
import { openSettingsTab } from './settings'

const pieces = [
  '0~-1~2~0~g1',
  '0~0~2~0~g1',
  '1~0~2~0~g1',
  '0~2~2~0~g1',
  '1~2~2~0~g1',
  '2~2~2~0~g1',
]

type RGB = [number, number, number]
type HexPoint = {
  q: number
  r: number
  altitude: number
}

function samplePixel(
  image: PNG,
  point: { x: number; y: number },
  radius = 1,
): RGB {
  const channels: [number[], number[], number[]] = [[], [], []]
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const offset =
        (Math.round(point.y + dy) * image.width + Math.round(point.x + dx)) * 4
      for (let channel = 0; channel < 3; channel += 1) {
        channels[channel].push(image.data[offset + channel])
      }
    }
  }
  return channels.map((channel) => {
    channel.sort((a, b) => a - b)
    return channel[Math.floor(channel.length / 2)]
  }) as RGB
}

async function sampleHex(
  page: Page,
  hex: HexPoint,
  edge: boolean,
): Promise<RGB> {
  const point = await page.evaluate(
    ({ q, r, altitude, edge }) =>
      (() => {
        const surfaceAltitude = altitude + 0.077
        const center = window.__TEST__?.screenPosOfHex({
          q,
          r,
          altitude: edge ? surfaceAltitude : altitude,
        })
        if (!center || !edge) return center
        const insideEdge = window.__TEST__?.screenPosOfHexEdge({
          q,
          r,
          altitude: surfaceAltitude,
          edge: 0,
        })
        if (!insideEdge) return null
        const toBoundary = 0.5 / 0.35
        return {
          x: center.x + (insideEdge.x - center.x) * toBoundary,
          y: center.y + (insideEdge.y - center.y) * toBoundary,
        }
      })(),
    { ...hex, edge },
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!point || !canvas) throw new Error('Hex pixel sample is off screen')
  const image = PNG.sync.read(await page.screenshot())
  return samplePixel(
    image,
    {
      x: canvas.x + point.x,
      y: canvas.y + point.y,
    },
    edge ? 0 : 1,
  )
}

async function sampleHexEdges(page: Page, hex: HexPoint): Promise<RGB[]> {
  const points = await page.evaluate(({ q, r, altitude }) => {
    const surfaceAltitude = altitude + 0.077
    const center = window.__TEST__?.screenPosOfHex({
      q,
      r,
      altitude: surfaceAltitude,
    })
    if (!center) return null
    return Array.from({ length: 6 }, (_, edge) => {
      const insideEdge = window.__TEST__?.screenPosOfHexEdge({
        q,
        r,
        altitude: surfaceAltitude,
        edge,
      })
      if (!insideEdge) return null
      const toBoundary = 0.5 / 0.35
      return {
        x: center.x + (insideEdge.x - center.x) * toBoundary,
        y: center.y + (insideEdge.y - center.y) * toBoundary,
      }
    })
  }, hex)
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!points || !canvas) throw new Error('Hex pixel sample is off screen')
  const image = PNG.sync.read(await page.screenshot())
  return points.map((point) => {
    if (!point) throw new Error('Hex edge pixel sample is off screen')
    return samplePixel(
      image,
      { x: canvas.x + point.x, y: canvas.y + point.y },
      0,
    )
  })
}

function colorDistance(first: RGB, second: RGB) {
  return Math.sqrt(
    first.reduce(
      (sum, channel, index) => sum + (channel - second[index]) ** 2,
      0,
    ),
  )
}

for (const shape of ['rectangle', 'infinite'] as const) {
  for (const theme of ['light', 'dark'] as const) {
    for (const look of ['Models', 'Flat tiles'] as const) {
      test(`Bird's-eye grid separates deep levels (${shape}, ${look}, ${theme})`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: theme })
        const hexMap = {
          ...FIXTURE_HEX_MAP,
          id: `birds-eye-grid-${shape}`,
          shape,
        }
        await page.goto(mapUrl(hexMap, pieces))
        await waitForAppReady(page)

        const generalSettings = await openSettingsTab(page, 'General')
        await generalSettings.getByRole('combobox', { name: 'Theme' }).click()
        await page
          .getByRole('option', {
            name: theme === 'dark' ? 'Dark' : 'Light',
            exact: true,
          })
          .click()
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme)

        const settings = await openSettingsTab(page, '3D View')
        await settings.getByRole('combobox', { name: 'Camera mode' }).click()
        await page.getByRole('option', { name: "Bird's eye" }).click()
        if (look === 'Flat tiles') {
          await settings
            .getByRole('combobox', { name: "Bird's eye look" })
            .click()
          await page.getByRole('option', { name: 'Flat tiles' }).click()
        }
        await settings.getByRole('button', { name: 'Close settings' }).click()
        await waitForAppReady(page)

        const viewingLevel = page.locator('input[type="number"]')
        await viewingLevel.fill('3')
        await expect
          .poll(() =>
            page.evaluate(() => window.__TEST__?.snapshot().viewingLevel),
          )
          .toBe(3)

        const deep = { q: -1, r: 2, altitude: 1 }
        const oneBelow = { q: 0, r: 2, altitude: 1 }
        const current = { q: 2, r: 2, altitude: 2 }
        const gridColor: RGB =
          theme === 'dark' ? [169, 189, 173] : [89, 107, 99]
        await viewingLevel.fill('2')
        await expect
          .poll(() =>
            page.evaluate(() => window.__TEST__?.snapshot().viewingLevel),
          )
          .toBe(2)
        await waitForAppReady(page)
        const oneLevelBelowPixels = await sampleHexEdges(page, deep)
        await viewingLevel.fill('3')
        await expect
          .poll(() =>
            page.evaluate(() => window.__TEST__?.snapshot().viewingLevel),
          )
          .toBe(3)
        await waitForAppReady(page)
        const deepGridPixels = await sampleHexEdges(page, deep)
        if (shape === 'rectangle') {
          expect(
            Math.min(
              ...deepGridPixels.map((pixel) => colorDistance(pixel, gridColor)),
            ),
          ).toBeLessThan(
            Math.min(
              ...oneLevelBelowPixels.map((pixel) =>
                colorDistance(pixel, gridColor),
              ),
            ) - 5,
          )
        } else {
          expect(
            deepGridPixels.some(
              (pixel, index) =>
                colorDistance(pixel, gridColor) + 20 <
                colorDistance(oneLevelBelowPixels[index], gridColor),
            ),
          ).toBe(true)
        }
        expect(
          colorDistance(
            await sampleHex(page, current, false),
            await sampleHex(page, oneBelow, false),
          ),
        ).toBeGreaterThan(40)
      })
    }
  }
}

test('Bird’s-eye fixture map at viewed levels 2 to 5', async ({ page }) => {
  const evidencePieces = [...FIXTURE_PIECE_IDS, '2~1~2~0~g1', '3~1~2~0~g1']
  await page.goto(mapUrl(FIXTURE_HEX_MAP, evidencePieces))
  await waitForAppReady(page)
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: "Bird's eye" }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)

  const viewingLevel = page.locator('input[type="number"]')
  for (const level of [2, 3, 4, 5]) {
    await viewingLevel.fill(String(level))
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(level)
    await waitForAppReady(page)
    await saveEvidence(page, `birds-eye-grid-default-level-${level}`)
  }
})
