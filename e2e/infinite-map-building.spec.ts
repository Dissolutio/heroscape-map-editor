import type { BrowserContext, Page } from '@playwright/test'
import { cubeToPixel } from '../src/utils/hex-utils'
import {
  clickPiece,
  clickHex,
  dragPiece,
  expect,
  findPieceUid,
  mapUrl,
  setPen,
  test,
  waitForAppReady,
} from './fixtures'
import { openDrawer } from './drawer'
import { FIXTURE_HEX_MAP } from './fixture-map'

const INFINITE_MAP = {
  ...FIXTURE_HEX_MAP,
  id: 'e2e-infinite-building',
  name: 'E2E Infinite Building',
  shape: 'infinite' as const,
  width: 5,
  length: 5,
}
const PIECE_IDS = ['0~0~0~0~g1', '0~18~9~0~r1']
const URL = mapUrl(INFINITE_MAP, PIECE_IDS)
const DRAG_TARGET = { q: 22, r: 11, altitude: 0 }
const PLACE_TARGET = { q: 24, r: 12, altitude: 0 }
const PAN_TARGET = { q: 23, r: 13, altitude: 0 }

const pieceAt = (page: Page, inventoryID: string, q: number, r: number) =>
  page.evaluate(
    ({ inventoryID: id, q: x, r: y }) =>
      window.__TEST__
        ?.listPieces()
        .some(
          (piece) =>
            piece.inventoryID === id &&
            piece.pieceCoords.q === x &&
            piece.pieceCoords.r === y,
        ) ?? false,
    { inventoryID, q, r },
  )

async function openFarMap(page: Page) {
  await page.goto(URL)
  await waitForAppReady(page)
  const center = cubeToPixel({ q: 20, r: 10, s: -30 })
  await page.evaluate(
    ({ x, z }) => window.__TEST__?.setCamera([x, 40, z + 25], [x, 0, z]),
    { x: center.x, z: center.y },
  )
  await waitForAppReady(page)
}

/**
 * The camera eases into place, and the dock resizes the canvas. Wait until
 * neither has moved for 20 drawn frames. Count frames, not time: on a slow
 * renderer one frame can outlast any short pause, and look like stillness.
 */
async function waitForStillCanvas(
  page: Page,
  hex: { q: number; r: number; altitude: number },
) {
  await page.evaluate(
    (target) =>
      new Promise<void>((resolve) => {
        let last = ''
        let stillFrames = 0
        const check = () => {
          const canvas = document
            .querySelector('canvas')
            ?.getBoundingClientRect()
          const now = JSON.stringify([
            window.__TEST__?.cameraPose(),
            window.__TEST__?.screenPosOfHex(target),
            canvas?.top,
            canvas?.height,
          ])
          stillFrames = now === last ? stillFrames + 1 : 0
          last = now
          if (stillFrames >= 20) resolve()
          else requestAnimationFrame(check)
        }
        requestAnimationFrame(check)
      }),
    hex,
  )
}

async function dispatchTouchTap(
  context: BrowserContext,
  page: Page,
  hex: { q: number; r: number; altitude: number },
) {
  const point = await page.evaluate(
    (target) => window.__TEST__?.screenPosOfHex(target) ?? null,
    hex,
  )
  const bounds = await page.locator('canvas').first().boundingBox()
  if (!point || !bounds) throw new Error('Infinite table target unavailable')
  const cdp = await context.newCDPSession(page)
  // Sent together, so a slow renderer can't turn the tap into a long press.
  await Promise.all([
    cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: bounds.x + point.x, y: bounds.y + point.y, id: 1 }],
    }),
    cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
  ])
  await cdp.detach()
}

async function dispatchTouchPieceTap(
  context: BrowserContext,
  page: Page,
  uid: string,
) {
  const point = await page.evaluate(
    (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
    uid,
  )
  const bounds = await page.locator('canvas').first().boundingBox()
  if (!point || !bounds) throw new Error('Infinite piece target unavailable')
  const cdp = await context.newCDPSession(page)
  // Sent together, so a slow renderer can't turn the tap into a long press.
  await Promise.all([
    cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: bounds.x + point.x, y: bounds.y + point.y, id: 1 }],
    }),
    cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
  ])
  await cdp.detach()
}

async function dispatchTouchDrag(
  context: BrowserContext,
  page: Page,
  uid: string,
  target: { q: number; r: number; altitude: number },
) {
  const points = await page.evaluate(
    ({ pieceUID, hex }) => ({
      from: window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
      to: window.__TEST__?.screenPosOfHex(hex) ?? null,
    }),
    { pieceUID: uid, hex: target },
  )
  const bounds = await page.locator('canvas').first().boundingBox()
  if (!points.from || !points.to || !bounds) {
    throw new Error('Infinite drag target unavailable')
  }
  const cdp = await context.newCDPSession(page)
  const from = { x: bounds.x + points.from.x, y: bounds.y + points.from.y }
  // A touch drag aims 64 px above the finger, so the piece stays visible.
  const to = { x: bounds.x + points.to.x, y: bounds.y + points.to.y + 64 }
  // Sent together: on a slow renderer, waiting for the press to be handled
  // first can take half a second, which is a long press, not a drag.
  const events = [
    cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ ...from, id: 1 }],
    }),
  ]
  for (let step = 1; step <= 6; step++) {
    const progress = step / 6
    events.push(
      cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [
          {
            x: from.x + (to.x - from.x) * progress,
            y: from.y + (to.y - from.y) * progress,
            id: 1,
          },
        ],
      }),
    )
  }
  await Promise.all(events)
  // `missedBy` and `touched` say why a press found no piece.
  await expect
    .poll(() =>
      page.evaluate(
        ({ pieceUID, pressed }) => {
          const state = window.__TEST__?.snapshot()
          const now = window.__TEST__?.screenPosOfPiece(pieceUID)
          const canvas = document.querySelector('canvas')
          const box = canvas?.getBoundingClientRect()
          const touched = document.elementFromPoint(pressed.x, pressed.y)
          return {
            state: state?.drag?.state ?? null,
            cancelled: state?.dragCancelReason ?? null,
            touched: touched === canvas ? 'canvas' : touched?.outerHTML,
            missedBy:
              now && box
                ? Math.round(
                    Math.hypot(
                      box.x + now.x - pressed.x,
                      box.y + now.y - pressed.y,
                    ),
                  )
                : null,
          }
        },
        { pieceUID: uid, pressed: from },
      ),
    )
    .toEqual({
      state: 'dragging',
      cancelled: null,
      touched: 'canvas',
      missedBy: 0,
    })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await cdp.detach()
}

async function panFromEmptyTable(context: BrowserContext, page: Page) {
  const point = await page.evaluate(
    (hex) => window.__TEST__?.screenPosOfHex(hex) ?? null,
    PAN_TARGET,
  )
  const bounds = await page.locator('canvas').first().boundingBox()
  if (!point || !bounds)
    throw new Error('Infinite table pan target unavailable')
  const x = bounds.x + point.x
  const y = bounds.y + point.y
  const pieceCount = await page.evaluate(
    () => window.__TEST__?.snapshot().pieceCount,
  )
  const before = await page.evaluate(() => window.__TEST__?.cameraPose())
  if (!before || pieceCount === undefined)
    throw new Error('Camera pose unavailable')
  const cdp = await context.newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 1 }],
  })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: x + 45, y: y + 30, id: 1 }],
  })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await cdp.detach()
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => window.__TEST__?.cameraPose()))?.target,
    )
    .not.toEqual(before.target)
  await waitForAppReady(page)
  expect(await pieceAt(page, 'g1', PLACE_TARGET.q, PLACE_TARGET.r)).toBe(true)
  expect(
    await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
  ).toBe(pieceCount)
}

async function pinchFromEmptyTable(context: BrowserContext, page: Page) {
  const point = await page.evaluate(
    (hex) => window.__TEST__?.screenPosOfHex(hex) ?? null,
    PAN_TARGET,
  )
  const bounds = await page.locator('canvas').first().boundingBox()
  const before = await page.evaluate(() => ({
    zoom: window.__TEST__?.cameraPose()?.zoom,
    pieceCount: window.__TEST__?.snapshot().pieceCount,
  }))
  if (!point || !bounds || before.zoom === undefined) {
    throw new Error('Infinite table pinch target unavailable')
  }
  const x = bounds.x + point.x
  const y = bounds.y + point.y
  const cdp = await context.newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [
      { x: x - 20, y, id: 1 },
      { x: x + 20, y, id: 2 },
    ],
  })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { x: x - 55, y, id: 1 },
      { x: x + 55, y, id: 2 },
    ],
  })
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  })
  await cdp.detach()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.cameraPose()?.zoom))
    .not.toBe(before.zoom)
  expect(
    await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
  ).toBe(before.pieceCount)
}

async function buildOnInfiniteMap(page: Page, touchContext?: BrowserContext) {
  await openFarMap(page)
  await waitForStillCanvas(page, DRAG_TARGET)
  const pose = await page.evaluate(() => window.__TEST__?.cameraPose())
  if (!pose) throw new Error('Camera pose unavailable')

  const rockUID = await findPieceUid(page, {
    inventoryID: 'r1',
    q: 18,
    r: 9,
  })
  if (touchContext) {
    await dispatchTouchPieceTap(touchContext, page, rockUID)
  } else {
    await clickPiece(page, rockUID)
  }
  await expect
    .poll(() =>
      page.evaluate(
        (uid) => window.__TEST__?.snapshot().selectedPieceIDs.includes(uid),
        rockUID,
      ),
    )
    .toBe(true)
  // Selecting opens the toolbox, which resizes the canvas under the piece.
  await waitForStillCanvas(page, DRAG_TARGET)
  if (touchContext) {
    await dispatchTouchDrag(touchContext, page, rockUID, DRAG_TARGET)
  } else {
    await dragPiece(page, rockUID, DRAG_TARGET)
  }
  await expect
    .poll(() => pieceAt(page, 'r1', DRAG_TARGET.q, DRAG_TARGET.r))
    .toBe(true)
  expect(await page.evaluate(() => window.__TEST__?.cameraPose())).toEqual(pose)

  await setPen(page, 'g', 1)
  await waitForStillCanvas(page, PLACE_TARGET)
  if (touchContext) {
    await dispatchTouchTap(touchContext, page, PLACE_TARGET)
  } else {
    await clickHex(page, PLACE_TARGET)
  }
  await expect
    .poll(() => pieceAt(page, 'g1', PLACE_TARGET.q, PLACE_TARGET.r))
    .toBe(true)
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
    .toBe(3)
  expect(await page.evaluate(() => window.__TEST__?.cameraPose())).toEqual(pose)
  return { pose, rockUID }
}

const undoButton = (page: Page) =>
  page.getByRole('button', { name: /^Undo/ }).first()

test('creates an infinite map by default and builds beyond the origin', async ({
  page,
}) => {
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  await openDrawer(page)
  await page.getByRole('button', { name: 'Create New Map' }).click()

  const dialog = page.getByRole('dialog', { name: 'New Map' })
  await expect(dialog.getByRole('radio', { name: 'Infinite' })).toBeChecked()
  await expect(
    dialog.getByText('Infinite: the grid grows as you build'),
  ).toHaveCount(0)
  await expect(dialog.getByTestId('infinite-map-diagram')).toHaveAttribute(
    'aria-label',
    'Infinite map showing a small built area on an expanding grid',
  )
  await expect(dialog.getByRole('slider')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Create' }).click()
  await waitForAppReady(page)

  await openDrawer(page)
  await expect(
    page.getByRole('button', { name: 'Resize / Shift' }),
  ).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Trim map' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(page.getByRole('navigation', { name: 'Map menu' })).toBeHidden()

  const placed = await page.evaluate(
    () =>
      window.__TEST__?.paintPiece('g1', { q: 90, r: -44, s: -46 }, 0) ?? false,
  )
  expect(placed).toBe(true)
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
    .toBe(1)
  expect(
    await page.evaluate(() => window.__TEST__?.listPieces()[0]?.pieceCoords),
  ).toEqual({ q: 90, r: -44, s: -46 })
})

test('builds and drags on an infinite map far from the origin, then undoes', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await buildOnInfiniteMap(page)

  await undoButton(page).click()
  await expect
    .poll(() => pieceAt(page, 'g1', PLACE_TARGET.q, PLACE_TARGET.r))
    .toBe(false)
  await undoButton(page).click()
  await expect.poll(() => pieceAt(page, 'r1', 18, 9)).toBe(true)
})

test('touch builds, pans from empty infinite table, and undoes', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: 'http://localhost:5173',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  try {
    const { pose } = await buildOnInfiniteMap(page, context)
    await panFromEmptyTable(context, page)
    await pinchFromEmptyTable(context, page)
    await undoButton(page).click()
    await expect
      .poll(() => pieceAt(page, 'g1', PLACE_TARGET.q, PLACE_TARGET.r))
      .toBe(false)
    await undoButton(page).click()
    await expect.poll(() => pieceAt(page, 'r1', 18, 9)).toBe(true)
    expect(
      await page.evaluate(() => window.__TEST__?.cameraPose()),
    ).not.toEqual(pose)
  } finally {
    await context.close()
  }
})
