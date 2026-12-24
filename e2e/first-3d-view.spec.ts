import type { Page } from '@playwright/test'
import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  expect,
  mapUrl,
  test,
  waitForAppReady,
  waitForStillCamera,
  waitForStillMap,
} from './fixtures'

/**
 * The first time the 3D view opens it looks at the map tilted, with all of it
 * in view; after that it comes back to wherever it was left.
 */

// A small map with a piece in each corner of its table
const map = { ...FIXTURE_HEX_MAP, id: 'first-3d', width: 8, length: 8 }
const pieces = [
  '0~0~0~0~g1',
  '0~7~0~0~g1',
  '0~-3~7~0~g1',
  '0~4~7~0~g1',
  '0~2~3~0~g7',
]
/** Screen pixels left clear between a piece and the edge of the canvas. */
const SPACE = 8

const elevation = async (page: Page) => {
  const pose = await page.evaluate(() => window.__TEST__?.cameraPose())
  if (!pose) throw new Error('No camera')
  const [x, y, z] = pose.position
  const [a, b, c] = pose.target
  return (Math.atan2(y - b, Math.hypot(x - a, z - c)) * 180) / Math.PI
}

async function expectTiltedWithEverything(page: Page) {
  await waitForStillCamera(page)
  await waitForStillMap(page)
  // acos(1 / √3) from straight above
  expect(await elevation(page)).toBeCloseTo(35.3, 0)
  const points = await page.evaluate(() =>
    window.__TEST__
      ?.listPieces()
      .map((piece) => window.__TEST__?.screenPosOfPiece(piece.uid) ?? null),
  )
  const canvas = await page.locator('canvas[data-engine]').boundingBox()
  if (!canvas) throw new Error('No canvas')
  expect(points).toHaveLength(pieces.length)
  for (const point of points ?? []) {
    expect(point).not.toBeNull()
    expect(point!.x).toBeGreaterThan(SPACE)
    expect(point!.x).toBeLessThan(canvas.width - SPACE)
    expect(point!.y).toBeGreaterThan(SPACE)
    expect(point!.y).toBeLessThan(canvas.height - SPACE)
  }
}

const view = (page: Page, mode: '2D' | '3D') =>
  page.getByRole('button', { name: `View ${mode} Map` }).click()

const startIn2D = (page: Page) =>
  page.addInitScript(() => {
    localStorage.setItem('cameraModePreference', JSON.stringify('birdsEye'))
  })

async function expectReturnsToWhereLeft(page: Page) {
  await page.evaluate(() => window.__TEST__?.setCamera([3, 18, 24], [5, 0, 4]))
  const left = await waitForStillCamera(page)
  await view(page, '2D')
  await waitForStillCamera(page)
  await view(page, '3D')
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.cameraPose()))
    .toEqual(left)
}

test('desktop: 3D opens tilted, and later returns to where it was left', async ({
  page,
}) => {
  await page.goto(mapUrl(map, pieces))
  await waitForAppReady(page)
  await expectTiltedWithEverything(page)
  await expectReturnsToWhereLeft(page)
})

test('desktop: 3D opens tilted when the app starts in 2D', async ({ page }) => {
  await startIn2D(page)
  await page.goto(mapUrl(map, pieces))
  await waitForAppReady(page)
  await view(page, '3D')
  await expectTiltedWithEverything(page)
  await expectReturnsToWhereLeft(page)
})

test.describe('phone', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  test('the first 3D view shows every piece with space around it', async ({
    page,
  }) => {
    await startIn2D(page)
    await page.goto(mapUrl(map, pieces))
    await waitForAppReady(page)
    await view(page, '3D')
    await expectTiltedWithEverything(page)
  })
})
