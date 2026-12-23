import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { openSettingsTab } from './settings'
import {
  expect,
  findPieceUid,
  mapUrl,
  saveEvidence,
  test,
  waitForAppReady,
} from './fixtures'
import { FIXTURE_HEX_MAP } from './fixture-map'

const pieces = [
  '0~0~2~0~g1',
  '0~4~2~0~g1',
  '1~4~2~0~g1',
  '2~4~2~0~g1',
  '3~4~2~0~g1',
  '4~4~2~0~g1',
]

type RGB = [number, number, number]
type Point = { x: number; y: number }

function samplePixel(image: PNG, point: Point): RGB {
  const channels: [number[], number[], number[]] = [[], [], []]
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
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

async function samplePiece(page: Page, uid: string) {
  const point = await page.evaluate(
    (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
    uid,
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!point || !canvas) throw new Error(`Piece ${uid} is not on screen`)
  return samplePixel(PNG.sync.read(await page.screenshot()), {
    x: canvas.x + point.x,
    y: canvas.y + point.y,
  })
}

for (const theme of ['light', 'dark'] as const) {
  for (const look of ['Models', 'Flat tiles'] as const) {
    test(`Bird's eye lower colors stay consistent (${look}, ${theme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: theme })
      await page.goto(mapUrl(FIXTURE_HEX_MAP, pieces))
      await waitForAppReady(page)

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

      const single = await findPieceUid(page, {
        inventoryID: 'g1',
        q: 0,
        r: 2,
      })
      const stackTop = await findPieceUid(page, {
        inventoryID: 'g1',
        q: 4,
        r: 2,
        altitude: 4,
      })
      const viewingLevel = page.locator('input[type="number"]')

      await viewingLevel.fill('2')
      await expect
        .poll(() =>
          page.evaluate(() => window.__TEST__?.snapshot().viewingLevel),
        )
        .toBe(2)
      const layers = () =>
        page.evaluate(() => window.__TEST__?.birdsEyeLayers())
      await expect
        .poll(async () => (await layers())?.lower?.pieceUIDs)
        .toContain(single)
      expect((await layers())?.lower?.pieceUIDs).not.toContain(stackTop)
      const oneLevelBelow = await samplePiece(page, single)
      await saveEvidence(page, `birds-eye-lower-fade-${look}-${theme}-one`)

      await viewingLevel.fill('6')
      await expect
        .poll(() =>
          page.evaluate(() => window.__TEST__?.snapshot().viewingLevel),
        )
        .toBe(6)
      await expect
        .poll(async () => (await layers())?.lower?.pieceUIDs)
        .toContain(stackTop)
      const fiveStackLevelsBelow = await samplePiece(page, stackTop)
      await saveEvidence(page, `birds-eye-lower-fade-${look}-${theme}-stack`)

      expect(oneLevelBelow[1] - oneLevelBelow[0]).toBeGreaterThan(2)
      expect(oneLevelBelow[1] - oneLevelBelow[2]).toBeGreaterThan(2)
      expect(fiveStackLevelsBelow[1] - fiveStackLevelsBelow[0]).toBeGreaterThan(
        2,
      )
      expect(fiveStackLevelsBelow[1] - fiveStackLevelsBelow[2]).toBeGreaterThan(
        2,
      )
      expect(
        Math.max(
          ...oneLevelBelow.map((channel, index) =>
            Math.abs(channel - fiveStackLevelsBelow[index]),
          ),
        ),
      ).toBeLessThan(14)
    })
  }
}
