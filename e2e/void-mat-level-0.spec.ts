import type { Page } from '@playwright/test'
import { getVoidMatHexes } from '../src/data/voidMat'
import { Pieces } from '../src/types'
import { FIXTURE_HEX_MAP } from './fixture-map'
import { expect, findPieceUid, mapUrl, test, waitForAppReady } from './fixtures'

const MAT_ORIGIN = { q: 4, r: 0, s: -4 }
const MAT_HEXES = getVoidMatHexes({
  inventoryID: Pieces.voidMat,
  pieceCoords: MAT_ORIGIN,
  rotation: 0,
})
const MAP = {
  ...FIXTURE_HEX_MAP,
  id: 'e2e-void-mat-level-0',
  name: 'E2E Void Mat Level 0',
  width: 12,
  length: 10,
}
// the mat, then a grass tile on every one of its full hexes
const URL = mapUrl(MAP, [
  `0~${MAT_ORIGIN.q}~${MAT_ORIGIN.r}~0~${Pieces.voidMat}`,
  ...MAT_HEXES.map(({ q, r }) => `0~${q}~${r}~0~${Pieces.grass1}`),
])

async function clickAt(
  page: Page,
  point: { x: number; y: number } | null | undefined,
) {
  if (!point) throw new Error('Target is not on screen')
  await page.locator('canvas').first().click({ position: point })
}

const snapshot = (page: Page) =>
  page.evaluate(() => window.__TEST__?.snapshot())

test('a fully covered Void Mat is selectable at viewing level 0', async ({
  page,
}) => {
  await page.goto(URL)
  await waitForAppReady(page)
  const mat = await findPieceUid(page, {
    inventoryID: Pieces.voidMat,
    q: MAT_ORIGIN.q,
    r: MAT_ORIGIN.r,
    altitude: 0,
  })

  const levelInput = page.locator('input[type="number"]')
  await levelInput.fill('0')
  await levelInput.press('Tab')
  await expect.poll(async () => (await snapshot(page))?.viewingLevel).toBe(0)
  await waitForAppReady(page)

  // by its origin hex
  await clickAt(
    page,
    await page.evaluate((id) => window.__TEST__?.screenPosOfPiece(id), mat),
  )
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([mat])

  // by a half-hex at its edge: the table ring just outside the full hexes
  await clickAt(
    page,
    await page.evaluate(() =>
      window.__TEST__?.screenPosOfHex({ q: 1, r: 8, altitude: 0 }),
    ),
  )
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([])
  await clickAt(
    page,
    await page.evaluate(
      (id) => window.__TEST__?.screenPosOfVoidMatHalfHex(id),
      mat,
    ),
  )
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([mat])

  // rotating it at level 0 leaves the level on 0
  await page.keyboard.press('q')
  await expect
    .poll(async () => (await snapshot(page))?.voidPieces[0]?.rotation)
    .not.toBe(0)
  expect((await snapshot(page))?.viewingLevel).toBe(0)
})
