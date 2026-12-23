import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { openSettingsTab } from './settings'
import {
  expect,
  FIXTURE_URL,
  saveEvidence,
  test,
  waitForAppReady,
  waitForStillCamera,
} from './fixtures'

const TABLE_COLOR = '#495963'
const ZOOM_LEVELS = [
  { name: 'close', distance: 8 },
  { name: 'medium', distance: 18 },
  { name: 'far', distance: 72 },
] as const
const VIEWS = [
  { name: 'Free camera', look: null },
  { name: "Bird's eye", look: 'Models' },
  { name: "Bird's eye", look: 'Flat tiles' },
] as const

type RGB = [number, number, number]
type Sample = { average: RGB; standardDeviation: number }

async function setView(
  page: Page,
  cameraMode: (typeof VIEWS)[number]['name'],
  look: (typeof VIEWS)[number]['look'],
) {
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: cameraMode }).click()
  if (look) {
    await settings.getByRole('combobox', { name: "Bird's eye look" }).click()
    await page.getByRole('option', { name: look }).click()
  }
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
}

async function sampleTable(
  page: Page,
  radius = 20,
  center = { x: 0.5, y: 0.5 },
) {
  const canvas = await page.locator('canvas[data-engine]').boundingBox()
  if (!canvas) throw new Error('The rendered canvas is missing')
  const image = PNG.sync.read(await page.screenshot())
  const centerX = Math.round(canvas.x + canvas.width * center.x)
  const centerY = Math.round(canvas.y + canvas.height * center.y)
  const channels: [number[], number[], number[]] = [[], [], []]

  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const offset = ((centerY + dy) * image.width + centerX + dx) * 4
      for (let channel = 0; channel < 3; channel += 1) {
        channels[channel].push(image.data[offset + channel])
      }
    }
  }

  const average = channels.map(
    (values) =>
      values.reduce((total, value) => total + value, 0) / values.length,
  ) as RGB
  const standardDeviation =
    channels.reduce((total, values, channel) => {
      const mean = average[channel]
      return (
        total +
        Math.sqrt(
          values.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
            values.length,
        )
      )
    }, 0) / 3

  return { average, standardDeviation } satisfies Sample
}

async function setCameraDistance(page: Page, distance: number) {
  await page.evaluate(async (cameraDistance) => {
    await window.__TEST__?.setCamera([0, cameraDistance, -1.5], [0, 0, -1.5])
  }, distance)
  await waitForStillCamera(page)
}

async function setLowCameraAngle(page: Page) {
  await page.evaluate(async () => {
    await window.__TEST__?.setCamera([0, 8, 7.5], [0, 0, -1.5])
  })
  await waitForStillCamera(page)
}

for (const theme of ['light', 'dark'] as const) {
  test(`table grain stays subtle in both looks (${theme} theme)`, async ({
    page,
  }) => {
    test.setTimeout(300_000)
    await page.emulateMedia({ colorScheme: theme })
    await page.addInitScript((tableColor) => {
      const settings = JSON.parse(localStorage.getItem('settings') ?? '{}')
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
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await expect
      .poll(() =>
        page.evaluate(() => {
          const settings = JSON.parse(localStorage.getItem('settings') ?? '{}')
          return settings.values?.lookSettings?.tableColor
        }),
      )
      .toBe(TABLE_COLOR)

    for (const view of VIEWS) {
      await setView(page, view.name, view.look)
      await setCameraDistance(page, 140)
      const plainColor = await sampleTable(page)

      for (const zoom of ZOOM_LEVELS) {
        await setCameraDistance(page, zoom.distance)
        const texturedColor = await sampleTable(page)
        const averageShift = Math.max(
          ...plainColor.average.map((channel, index) =>
            Math.abs(channel - texturedColor.average[index]),
          ),
        )

        expect(
          averageShift,
          `${view.name} ${zoom.name} average color`,
        ).toBeLessThan(9)
        if (zoom.name === 'close') {
          const localVariation = await sampleTable(page, 40)
          expect(
            localVariation.standardDeviation,
            `${view.name} neighboring table pixels`,
          ).toBeGreaterThan(0.5)
          expect(
            texturedColor.standardDeviation,
            `${view.name} subtle table contrast`,
          ).toBeLessThan(8)
        }

        if (view.name === 'Free camera') {
          await saveEvidence(page, `table-grain-${theme}-${zoom.name}`)
        }
      }

      if (view.name === 'Free camera') {
        await setLowCameraAngle(page)
        const lowAngleColor = await sampleTable(page, 20, {
          x: 0.75,
          y: 0.25,
        })
        const averageShift = Math.max(
          ...plainColor.average.map((channel, index) =>
            Math.abs(channel - lowAngleColor.average[index]),
          ),
        )
        expect(averageShift, 'low-angle average color').toBeLessThan(9)
        expect(
          lowAngleColor.standardDeviation,
          'low-angle table contrast',
        ).toBeLessThan(8)
      }
    }
  })
}
