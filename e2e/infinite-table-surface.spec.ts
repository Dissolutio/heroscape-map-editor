import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { cubeToPixel } from '../src/utils/hex-utils'
import { openSettingsTab } from './settings'
import {
  expect,
  mapUrl,
  pickFromMenu,
  test,
  waitForAppReady,
  waitForStillCamera,
} from './fixtures'
import { FIXTURE_HEX_MAP } from './fixture-map'

const TABLE_COLOR = '#495963'
const INFINITE_MAP_URL = mapUrl(
  {
    ...FIXTURE_HEX_MAP,
    id: 'infinite-table-surface',
    shape: 'infinite',
  },
  [],
)
const VIEWS = [
  { mode: 'Free camera', look: null },
  { mode: "Bird's eye", look: 'Models' },
  { mode: "Bird's eye", look: 'Flat tiles' },
] as const
const TIERS = [
  { tier: 'low', label: 'Low (classic look)' },
  { tier: 'medium', label: 'Medium (diffuse textures)' },
  { tier: 'high', label: 'High (PBR textures)' },
] as const

async function setView(
  page: Page,
  mode: (typeof VIEWS)[number]['mode'],
  look: (typeof VIEWS)[number]['look'],
) {
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: mode }).click()
  if (look) {
    await settings.getByRole('combobox', { name: "Bird's eye look" }).click()
    await page.getByRole('option', { name: look }).click()
  }
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
}

async function setGraphicsTier(page: Page, tier: (typeof TIERS)[number]) {
  const settings = await openSettingsTab(page, '3D View')
  await page.getByTestId('graphics-tier-select').click()
  await pickFromMenu(page, tier.label)
  if (tier.tier !== 'low') {
    await expect(page.getByTestId('graphics-texture-status')).toHaveText(
      'Textures ready',
    )
  }
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
}

async function sampleCanvasCenter(page: Page) {
  const canvas = await page.locator('canvas[data-engine]').boundingBox()
  if (!canvas) throw new Error('The rendered canvas is missing')
  const image = PNG.sync.read(await page.screenshot())
  const centerX = Math.round(canvas.x + canvas.width / 2)
  const centerY = Math.round(canvas.y + canvas.height / 2)
  const totals = [0, 0, 0]
  let count = 0
  for (let dy = -6; dy <= 6; dy += 1) {
    for (let dx = -6; dx <= 6; dx += 1) {
      const offset = ((centerY + dy) * image.width + centerX + dx) * 4
      for (let channel = 0; channel < 3; channel += 1) {
        totals[channel] += image.data[offset + channel]
      }
      count += 1
    }
  }
  return totals.map((total) => total / count)
}

async function compareTablePixelsNearAndFar(page: Page) {
  const near = { x: 0, z: 0 }
  const farPixel = cubeToPixel({ q: 100, r: 100, s: -200 })
  const far = { x: farPixel.x, z: farPixel.y }
  const sampleAt = async (center: { x: number; z: number }) => {
    await page.evaluate(async ({ x, z }) => {
      await window.__TEST__?.setCamera([x, 8, z + 9], [x, 0, z])
    }, center)
    await waitForStillCamera(page)
    return sampleCanvasCenter(page)
  }
  const onTable = await sampleAt(near)
  const beyondOldTable = await sampleAt(far)
  const largestChannelDifference = Math.max(
    ...onTable.map((channel, index) =>
      Math.abs(channel - beyondOldTable[index]),
    ),
  )
  expect(largestChannelDifference).toBeLessThan(10)
}

for (const theme of ['light', 'dark'] as const) {
  for (const width of [390, 360]) {
    test(`infinite table has no edge in every look and tier (${theme}, ${width}px)`, async ({
      page,
    }) => {
      test.setTimeout(300_000)
      await page.setViewportSize({ width, height: 844 })
      await page.emulateMedia({ colorScheme: theme })
      await page.addInitScript((tableColor) => {
        const settings = JSON.parse(localStorage.getItem('settings') ?? '{}')
        settings.v = 1
        settings.values = {
          ...settings.values,
          lookSettings: {
            ...settings.values?.lookSettings,
            tableColor,
            customTableColor: true,
          },
        }
        localStorage.setItem('settings', JSON.stringify(settings))
      }, TABLE_COLOR)
      await page.goto(INFINITE_MAP_URL)
      await waitForAppReady(page)

      for (const view of VIEWS) {
        await setView(page, view.mode, view.look)
        for (const tier of TIERS) {
          await setGraphicsTier(page, tier)
          await compareTablePixelsNearAndFar(page)
        }
      }
    })
  }
}
