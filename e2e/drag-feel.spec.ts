import type { Page } from '@playwright/test'
import type { E2EDragFrame } from '../src/e2e/types'
import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  expect,
  findPieceUid,
  mapUrl,
  setPen,
  test,
  waitForAppReady,
  waitForStillCamera,
  waitForStillMap,
} from './fixtures'

/**
 * A dragged piece looks like what is on the map (the flat tile in the flat
 * view), and turning it turns it around the point the pointer holds, without
 * moving that point. Checked on every frame drawn, through the test bridge's
 * drag frame log.
 */

const map = {
  ...FIXTURE_HEX_MAP,
  id: 'e2e-drag-feel',
  name: 'E2E Drag Feel',
  shape: 'rectangle',
  width: 16,
  length: 16,
}
// a 7-hex tile, a 24-hex tile, two 1-hex tiles and a castle wall on its base
const pieces = [
  '0~3~5~0~g7',
  '0~1~10~0~g24',
  '0~7~3~0~r1',
  '0~8~3~0~r1',
  '0~8~8~0~cbs',
  '0~8~8~1~cws',
]
const URL = mapUrl(map, pieces)
const GHOST = /^(flat|land3d|model):/

type Point = { x: number; y: number }

const canvasBox = async (page: Page) => {
  const box = await page.locator('canvas[data-engine]').boundingBox()
  if (!box) throw new Error('No canvas')
  return box
}
const pageHex = async (page: Page, q: number, r: number, altitude = 0) => {
  const point = await page.evaluate(
    (hex) => window.__TEST__?.screenPosOfHex(hex) ?? null,
    { q, r, altitude },
  )
  const box = await canvasBox(page)
  if (!point) throw new Error(`Hex ${q},${r} is not on screen`)
  return { x: box.x + point.x, y: box.y + point.y }
}
const pagePiece = async (page: Page, uid: string) => {
  const point = await page.evaluate(
    (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
    uid,
  )
  const box = await canvasBox(page)
  if (!point) throw new Error(`Piece ${uid} is not on screen`)
  return { x: box.x + point.x, y: box.y + point.y }
}

async function open(page: Page, view: '2D' | '3D') {
  await page.goto(URL)
  await waitForAppReady(page)
  const button = page.getByRole('button', { name: `View ${view} Map` })
  if ((await button.getAttribute('aria-pressed')) !== 'true') {
    await button.click()
  }
  await waitForStillCamera(page)
  await waitForStillMap(page)
  await setPen(page, 'select', 0)
}

const startLog = (page: Page) =>
  page.evaluate(() => window.__TEST__?.startDragFrameLog())
const readLog = (page: Page) =>
  page.evaluate(() => window.__TEST__?.dragFrameLog() ?? [])
/** Frames drawn while the drag went on, once its ghost was up. */
const ghostFrames = (frames: E2EDragFrame[]) =>
  frames.filter(
    (frame) =>
      frame.state === 'dragging' &&
      frame.visuals.some((visual) => GHOST.test(visual)),
  )

async function moveTo(page: Page, to: Point) {
  await page.mouse.move(to.x, to.y, { steps: 6 })
  await waitForStillMap(page)
}

/** Press on `from` and drag to `to`, keeping the button down. */
async function dragTo(page: Page, from: Point, to: Point) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await moveTo(page, to)
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().drag?.state))
    .toBe('dragging')
}

/** Where on the canvas the ghost must hold for a pointer at `point`. */
async function onCanvas(page: Page, point: Point) {
  const box = await canvasBox(page)
  return { x: point.x - box.x, y: point.y - box.y }
}

function expectHeldAt(frames: E2EDragFrame[], at: Point) {
  const dragging = ghostFrames(frames)
  expect(dragging.length).toBeGreaterThan(0)
  for (const frame of dragging) {
    expect(frame.held).not.toBeNull()
    expect(
      Math.hypot(frame.held!.x - at.x, frame.held!.y - at.y),
    ).toBeLessThanOrEqual(1)
  }
}

/** Turn every way there is, fast, and check the held point never leaves. */
async function turnAndCheck(page: Page, at: Point) {
  await startLog(page)
  await page.mouse.wheel(0, 100)
  await page.waitForTimeout(300)
  await page.keyboard.press('r')
  await page.keyboard.press('r')
  await page.keyboard.press('Shift+R')
  await page.waitForTimeout(100)
  await page.mouse.wheel(0, -100)
  await page.waitForTimeout(150)
  await page.mouse.wheel(0, -100)
  await page.waitForTimeout(600)
  const frames = await readLog(page)
  expectHeldAt(frames, await onCanvas(page, at))
}

function expectOnlyFlat(frames: E2EDragFrame[]) {
  for (const frame of frames) {
    expect(
      frame.visuals.filter((visual) => /^(land3d|model):/.test(visual)),
    ).toEqual([])
  }
  // the ghost is up by the second frame of the drag, and stays up
  const dragging = frames.filter((frame) => frame.state === 'dragging')
  const first = dragging.findIndex((frame) =>
    frame.visuals.some((visual) => visual.startsWith('flat:')),
  )
  expect(first).toBeGreaterThanOrEqual(0)
  expect(first).toBeLessThanOrEqual(1)
  for (const frame of dragging.slice(first)) {
    expect(frame.visuals.some((visual) => visual.startsWith('flat:'))).toBe(
      true,
    )
  }
}

test('2D: moving a tile shows the flat tile in every frame', async ({
  page,
}) => {
  await open(page, '2D')
  const uid = await findPieceUid(page, { inventoryID: 'g7' })
  const from = await pagePiece(page, uid)
  await page.mouse.move(from.x, from.y)
  await startLog(page)
  await page.mouse.down()
  await moveTo(page, await pageHex(page, 6, 6))
  await page.mouse.wheel(0, 100)
  await page.waitForTimeout(300)
  // over the 24-hex tile, where it doesn't fit
  await moveTo(page, await pageHex(page, 2, 10))
  await moveTo(page, await pageHex(page, 6, 6))
  await page.mouse.up()
  await waitForStillMap(page)
  const frames = await readLog(page)
  expect(frames.length).toBeGreaterThan(5)
  expectOnlyFlat(frames)
})

test('2D: pulling a tile from the dock shows the flat tile in every frame', async ({
  page,
}) => {
  await open(page, '2D')
  const stock = page.locator('[data-stock=g7]')
  const box = await stock.boundingBox()
  if (!box) throw new Error('No stock button')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await startLog(page)
  await page.mouse.down()
  await moveTo(page, await pageHex(page, 6, 6))
  await page.keyboard.press('r')
  await page.waitForTimeout(300)
  await page.mouse.up()
  await waitForStillMap(page)
  expectOnlyFlat(await readLog(page))
})

test('2D: the pen preview is the flat tile too, not its 3D lower part', async ({
  page,
}) => {
  await open(page, '2D')
  await setPen(page, 'g7', 0)
  const to = await pageHex(page, 6, 6)
  await startLog(page)
  await moveTo(page, to)
  await expect
    .poll(async () =>
      (await readLog(page)).some((frame) => frame.visuals.includes('flat:g7')),
    )
    .toBe(true)
  expect(
    (await readLog(page))
      .flatMap((frame) => frame.visuals)
      .filter((visual) => /^(land3d|model):/.test(visual)),
  ).toEqual([])
})

for (const view of ['2D', '3D'] as const) {
  test(`${view}: a turn keeps the held point under the pointer`, async ({
    page,
  }) => {
    await open(page, view)
    const uid = await findPieceUid(page, { inventoryID: 'g7' })
    const to = await pageHex(page, 6, 6)
    await dragTo(page, await pagePiece(page, uid), to)
    await turnAndCheck(page, to)
  })

  test(`${view}: several pieces turn around the pointer`, async ({ page }) => {
    await open(page, view)
    const [first, second] = await page.evaluate(
      () =>
        window.__TEST__
          ?.listPieces()
          .filter((piece) => piece.inventoryID === 'r1')
          .map((piece) => piece.uid) ?? [],
    )
    await page.evaluate(
      (ids) => window.__TEST__?.setSelectedPieceIDs(ids),
      [first, second],
    )
    await waitForStillMap(page)
    const to = await pageHex(page, 5, 7)
    await dragTo(page, await pagePiece(page, first), to)
    await turnAndCheck(page, to)
  })

  test(`${view}: a piece with a part on it turns around the pointer`, async ({
    page,
  }) => {
    await open(page, view)
    const base = await findPieceUid(page, { inventoryID: 'cbs' })
    const wall = await findPieceUid(page, { inventoryID: 'cws' })
    await page.evaluate(
      (ids) => window.__TEST__?.setSelectedPieceIDs(ids),
      [wall, base],
    )
    await waitForStillMap(page)
    const to = await pageHex(page, 5, 8)
    await dragTo(page, await pagePiece(page, wall), to)
    await turnAndCheck(page, to)
  })
}

test('with reduced motion a turn also leaves the held point alone', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await open(page, '2D')
  const uid = await findPieceUid(page, { inventoryID: 'g7' })
  const to = await pageHex(page, 6, 6)
  await dragTo(page, await pagePiece(page, uid), to)
  await turnAndCheck(page, to)
})

test.describe('phone', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  test('a second finger turns the piece without moving it', async ({
    page,
  }) => {
    await open(page, '2D')
    const uid = await findPieceUid(page, { inventoryID: 'g7' })
    const from = await pagePiece(page, uid)
    const cdp = await page.context().newCDPSession(page)
    const touch = (
      type: 'touchStart' | 'touchMove' | 'touchEnd',
      points: (Point & { id: number })[],
    ) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points })
    // the piece hangs 64px above the finger; stay clear of the screen edges
    const finger = { x: 195, y: from.y + 100, id: 1 }
    await touch('touchStart', [{ ...from, id: 1 }])
    await touch('touchMove', [finger])
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().drag?.state))
      .toBe('dragging')
    await waitForStillMap(page)
    await startLog(page)
    const other = { x: 330, y: finger.y, id: 2 }
    for (let turn = 0; turn < 3; turn += 1) {
      await touch('touchStart', [finger, other])
      await touch('touchEnd', [finger])
      await page.waitForTimeout(150)
    }
    await page.waitForTimeout(600)
    expectHeldAt(
      await readLog(page),
      await onCanvas(page, { x: finger.x, y: finger.y - 64 }),
    )
    await touch('touchEnd', [])
    await cdp.detach()
  })
})
