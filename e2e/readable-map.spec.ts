import { test, type Page } from '@playwright/test'
import { PNG } from 'pngjs'
import {
  clickPiece,
  expect,
  findPieceUid,
  mapUrl,
  waitForAppReady,
} from './fixtures'
import { openSettingsTab } from './settings'

const map = {
  id: 'readable-map',
  name: 'Readable map',
  author: '',
  version: 1,
  shape: 'rectangle',
  width: 8,
  length: 8,
}
const pieces = [
  '0~2~2~0~g3',
  '0~5~2~0~g1',
  '1~2~2~0~r3',
  '1~3~2~0~g1',
  '1~5~2~0~r1',
  '1~4~4~0~g1',
]
const snapshot = (page: Page) =>
  page.evaluate(() => window.__TEST__?.snapshot())

async function setLook(page: Page, look: 'Models' | 'Flat tiles') {
  const settings = await openSettingsTab(page, '3D View')
  const camera = settings.getByRole('combobox', { name: 'Camera mode' })
  if ((await snapshot(page))?.cameraMode !== 'birdsEye') {
    await camera.click()
    await page.getByRole('option', { name: "Bird's eye" }).click()
  }
  const lookPicker = settings.getByRole('combobox', { name: "Bird's eye look" })
  if (
    (await snapshot(page))?.birdsEyeLook !==
    (look === 'Models' ? 'models' : 'flatTiles')
  ) {
    await lookPicker.click()
    await page.getByRole('option', { name: look, exact: true }).click()
  }
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
}

async function verifyInspection(page: Page, touch = false) {
  const grass = await findPieceUid(page, { inventoryID: 'g1', q: 3, r: 2 })
  const rock = await findPieceUid(page, { inventoryID: 'r3', q: 2, r: 2 })
  const floating = await findPieceUid(page, { inventoryID: 'g1', q: 4, r: 4 })
  const other = await findPieceUid(page, { inventoryID: 'r1', q: 5, r: 2 })
  const readMap = () =>
    page.evaluate(() => ({
      pieces: window.__TEST__?.listPieces(),
      undo: window.__TEST__?.snapshot().undoCount,
    }))
  const before = await readMap()
  const pointOf = async (uid: string) => {
    const canvas = await page.locator('canvas').first().boundingBox()
    const point = await page.evaluate(
      (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID),
      uid,
    )
    if (!canvas || !point) throw new Error(`Piece ${uid} is not visible`)
    return { x: canvas.x + point.x, y: canvas.y + point.y }
  }
  if (touch) {
    const point = await pointOf(grass)
    await page.touchscreen.tap(point.x, point.y)
  } else {
    await clickPiece(page, grass)
  }
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([grass])
  await expect
    .poll(async () => (await snapshot(page))?.pieceOutlineUIDs)
    .toContain(grass)
  await expect
    .poll(async () => (await snapshot(page))?.problemOutlineUIDs)
    .toEqual(expect.arrayContaining([grass, rock, floating]))
  if (
    (await snapshot(page))?.cameraMode === 'birdsEye' &&
    (await snapshot(page))?.birdsEyeLook === 'flatTiles'
  ) {
    const colors = await page.evaluate(() =>
      window.__TEST__?.flatBirdsEyeLayers(),
    )
    expect(
      Object.values(colors ?? {}).flatMap((layer) =>
        Object.values(layer?.pieceStyles ?? {}),
      ),
    ).not.toContain('#fff59d')
  }
  const badge = touch
    ? page
        .getByTestId('selected-piece-toolbox')
        .getByRole('button', { name: /inspect conflict/i })
    : page.getByRole('button', { name: /inspect conflict/i }).first()
  if (touch) {
    expect((await badge.boundingBox())?.height).toBeGreaterThanOrEqual(44)
    await badge.tap()
  } else {
    await badge.click()
  }
  await expect(page.getByTestId('conflict-inspection')).toBeVisible()
  expect((await snapshot(page))?.selectedPieceIDs).toEqual([grass])
  await expect
    .poll(async () => (await snapshot(page))?.inspectionPieceUIDs)
    .toEqual(expect.arrayContaining([grass, rock]))
  expect(await readMap()).toEqual(before)
  await waitForAppReady(page)
  await expect(page.getByTestId('conflict-inspection')).toBeVisible()
  const point = await pointOf(other)
  if (touch) await page.touchscreen.tap(point.x, point.y)
  else await page.mouse.click(point.x, point.y)
  await expect(page.getByTestId('conflict-inspection')).toHaveCount(0)
  expect((await snapshot(page))?.selectedPieceIDs).toEqual([grass])
  expect(await readMap()).toEqual(before)
}

for (const look of ['Free', 'Models', 'Flat tiles'] as const) {
  test(`selection and conflict inspection preserve the map in ${look}`, async ({
    page,
  }) => {
    await page.goto(`${mapUrl(map, pieces)}&perHexLand=1&graphicsTier=medium`)
    await waitForAppReady(page)
    if (look !== 'Free') await setLook(page, look)
    await verifyInspection(page)
  })
}

test.describe('touch inspection', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 360, height: 640 },
    reducedMotion: 'reduce',
  })
  test('toolbox badge inspects the collision and the first map tap only closes it', async ({
    page,
  }) => {
    await page.goto(mapUrl(map, pieces))
    await waitForAppReady(page)
    await setLook(page, 'Flat tiles')
    await verifyInspection(page, true)
  })
})

test('a rock piece seam is darker than an edge inside a rock piece', async ({
  page,
}) => {
  await page.goto(
    `${mapUrl(map, ['0~2~2~0~r3', '0~4~2~0~r1'])}&perHexLand=1&graphicsTier=medium`,
  )
  await waitForAppReady(page)
  await setLook(page, 'Models')
  await expect
    .poll(async () => (await snapshot(page))?.landRenderer)
    .toBe('per-hex')
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('Missing canvas')
  const points = await page.evaluate(() =>
    [2, 3, 4].map((q) =>
      window.__TEST__?.screenPosOfHex({ q, r: 2, altitude: 1 }),
    ),
  )
  const [a, b, c] = points
  if (!a || !b || !c) throw new Error('Missing rock caps')
  const image = PNG.sync.read(await page.screenshot({ scale: 'css' }))
  const lightnessAtMidpoint = (p: typeof a, q: typeof a) => {
    const x = Math.round(canvas.x + (p.x + q.x) / 2)
    const y = Math.round(canvas.y + (p.y + q.y) / 2)
    let lightness = 0
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const i = ((y + dy) * image.width + x + dx) * 4
        lightness +=
          image.data[i] * 0.2126 +
          image.data[i + 1] * 0.7152 +
          image.data[i + 2] * 0.0722
      }
    }
    return lightness / 9
  }
  expect(lightnessAtMidpoint(b, c)).toBeLessThan(lightnessAtMidpoint(a, b))
})
