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
import { openSettingsTab } from './settings'
import { FIXTURE_HEX_MAP } from './fixture-map'
import { getBoardHex3DCoords } from '../src/utils/map-utils'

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
const EDGE_PIECE_IDS = ['0~20~10~0~g1', '0~18~9~0~r1']
const EDGE_INFINITE_URL = mapUrl(INFINITE_MAP, EDGE_PIECE_IDS)
const FIXED_EDGE_MAP = {
  ...FIXTURE_HEX_MAP,
  id: 'e2e-fixed-edge-pan',
  width: 60,
  length: 60,
}
const FIXED_EDGE_PIECE_IDS = ['0~15~30~0~g1', '0~13~29~0~r1']
const FIXED_EDGE_URL = mapUrl(FIXED_EDGE_MAP, FIXED_EDGE_PIECE_IDS)
const DRAG_TARGET = { q: 22, r: 11, altitude: 0 }
const FIXED_DRAG_TARGET = { q: 16, r: 30, altitude: 0 }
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

async function waitForStillCamera(page: Page) {
  return page.evaluate(
    () =>
      new Promise<ReturnType<NonNullable<Window['__TEST__']>['cameraPose']>>(
        (resolve) => {
          let previous = ''
          let stillFrames = 0
          const check = () => {
            const pose = window.__TEST__?.cameraPose() ?? null
            const current = JSON.stringify(pose)
            stillFrames = current === previous ? stillFrames + 1 : 0
            previous = current
            if (stillFrames >= 10) resolve(pose)
            else requestAnimationFrame(check)
          }
          requestAnimationFrame(check)
        },
      ),
  )
}

async function setCameraMode(page: Page, mode: "Bird's eye" | 'Free camera') {
  const settings = await openSettingsTab(page, '3D View')
  const cameraMode = settings.getByRole('combobox', { name: 'Camera mode' })
  await cameraMode.click()
  await page.getByRole('option', { name: mode }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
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

for (const mapType of ['infinite', 'fixed'] as const) {
  for (const mode of ["Bird's eye", 'Free camera'] as const) {
    test(`${mode}: a held touch drag edge-pans on a ${mapType} map`, async ({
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
        const isInfinite = mapType === 'infinite'
        const settleHex = isInfinite ? DRAG_TARGET : FIXED_DRAG_TARGET
        await page.goto(isInfinite ? EDGE_INFINITE_URL : FIXED_EDGE_URL)
        await waitForAppReady(page)
        await setCameraMode(page, mode)
        const centerCoords = isInfinite
          ? { q: 20, r: 10, s: -30 }
          : { q: 15, r: 30, s: -45 }
        const center = getBoardHex3DCoords({ ...centerCoords, altitude: 0 })
        await page.evaluate(
          ({ x, z, isBirdsEye }) =>
            window.__TEST__?.setCamera(
              isBirdsEye ? [x, 40, z + 25] : [x + 15, 20, z + 20],
              [x, 0, z],
            ),
          { x: center.x, z: center.z, isBirdsEye: mode === "Bird's eye" },
        )
        await waitForStillCanvas(page, settleHex)
        const rockUID = await findPieceUid(page, {
          inventoryID: 'r1',
          q: isInfinite ? 18 : 13,
          r: isInfinite ? 9 : 29,
        })
        const fixedPieceUID = await findPieceUid(page, {
          inventoryID: 'g1',
          q: isInfinite ? 20 : 15,
          r: isInfinite ? 10 : 30,
        })
        await clickPiece(page, rockUID)
        await waitForStillCanvas(page, settleHex)

        const fixedPieceBeforePan = await page.evaluate(
          (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
          fixedPieceUID,
        )
        const origin = await page.evaluate(
          (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
          rockUID,
        )
        const canvas = await page.locator('canvas').first().boundingBox()
        const viewport = page.viewportSize()
        if (!origin || !canvas || !viewport) {
          throw new Error('Touch drag setup is unavailable')
        }

        const cdp = await context.newCDPSession(page)
        const start = { x: canvas.x + origin.x, y: canvas.y + origin.y }
        const edgePoint = { x: viewport.width - 2, y: viewport.height / 2 }
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchStart',
          touchPoints: [{ ...start, id: 1 }],
        })
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: start.x + 12, y: start.y, id: 1 }],
        })
        await expect
          .poll(() =>
            page.evaluate(() => window.__TEST__?.snapshot().drag?.state),
          )
          .toBe('dragging')

        const poseBefore = await page.evaluate(
          () => window.__TEST__?.cameraPose() ?? null,
        )
        const targetBeforeHold = await page.evaluate(
          () => window.__TEST__?.snapshot().drag?.targetHex ?? null,
        )
        const trackedPieceBeforeHold = origin
        const panFramesPromise = page.evaluate(
          (fixedPieceUID) =>
            new Promise<
              {
                camera: number[] | undefined
                fixedPiece: unknown
              }[]
            >((resolve) => {
              const samples: {
                camera: number[] | undefined
                fixedPiece: unknown
              }[] = []
              const sample = () => {
                samples.push({
                  camera: window.__TEST__?.cameraPose()?.position,
                  fixedPiece: window.__TEST__?.screenPosOfPiece(fixedPieceUID),
                })
                if (samples.length === 6) resolve(samples)
                else requestAnimationFrame(sample)
              }
              requestAnimationFrame(sample)
            }),
          fixedPieceUID,
        )
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ ...edgePoint, id: 1 }],
        })
        const panFrames = await panFramesPromise
        expect(
          new Set(panFrames.map(({ camera }) => JSON.stringify(camera))).size,
        ).toBeGreaterThan(1)
        expect(
          new Set(panFrames.map(({ fixedPiece }) => JSON.stringify(fixedPiece)))
            .size,
        ).toBeGreaterThan(1)
        const poseBeforeHold = await page.evaluate(
          () => window.__TEST__?.cameraPose() ?? null,
        )
        expect(poseBeforeHold).not.toEqual(poseBefore)
        await expect
          .poll(() =>
            page.evaluate(
              (uid) => window.__TEST__?.screenPosOfPiece(uid),
              fixedPieceUID,
            ),
          )
          .not.toEqual(fixedPieceBeforePan)
        await expect
          .poll(() =>
            page.evaluate(() => window.__TEST__?.snapshot().drag?.targetHex),
          )
          .not.toEqual(targetBeforeHold)
        const middlePoint = {
          x: canvas.x + canvas.width * 0.4,
          y: canvas.y + canvas.height / 2,
        }
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ ...middlePoint, id: 1 }],
        })
        const stoppedPose = await waitForStillCamera(page)
        expect(
          await page.evaluate(() => window.__TEST__?.cameraPose()),
        ).toEqual(stoppedPose)
        const target = await page.evaluate(
          () => window.__TEST__?.snapshot().drag?.targetHex ?? null,
        )
        expect(target).not.toBeNull()
        const fixedPieceBeforeDrop = await page.evaluate(
          (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
          fixedPieceUID,
        )
        expect(fixedPieceBeforeDrop).not.toEqual(fixedPieceBeforePan)
        const poseBeforeDrop = await page.evaluate(
          () => window.__TEST__?.cameraPose() ?? null,
        )
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        })
        await cdp.detach()

        await expect
          .poll(() => page.evaluate(() => window.__TEST__?.snapshot().drag))
          .toBeNull()
        await waitForStillCamera(page)
        expect(
          await page.evaluate(() => window.__TEST__?.cameraPose()),
        ).toEqual(poseBeforeDrop)
        expect(
          await page.evaluate(
            (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
            fixedPieceUID,
          ),
        ).toEqual(fixedPieceBeforeDrop)
        if (isInfinite) {
          await expect
            .poll(() => pieceAt(page, 'r1', target!.q, target!.r))
            .toBe(true)
        } else {
          await expect.poll(() => pieceAt(page, 'r1', 13, 29)).toBe(true)
        }
      } finally {
        await context.close()
      }
    })
  }
}

test('cancelling while touch edge-panning stops and keeps the piece in place', async ({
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
    await page.goto(URL)
    await waitForAppReady(page)
    await setCameraMode(page, "Bird's eye")
    const center = cubeToPixel({ q: 20, r: 10, s: -30 })
    await page.evaluate(
      ({ x, z }) => window.__TEST__?.setCamera([x, 40, z + 25], [x, 0, z]),
      { x: center.x, z: center.y },
    )
    await waitForStillCanvas(page, DRAG_TARGET)
    const rockUID = await findPieceUid(page, {
      inventoryID: 'r1',
      q: 18,
      r: 9,
    })
    await clickPiece(page, rockUID)
    await waitForStillCanvas(page, DRAG_TARGET)

    const origin = await page.evaluate(
      (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
      rockUID,
    )
    const canvas = await page.locator('canvas').first().boundingBox()
    const viewport = page.viewportSize()
    if (!origin || !canvas || !viewport) {
      throw new Error('Cancel touch target is unavailable')
    }
    const start = { x: canvas.x + origin.x, y: canvas.y + origin.y }
    const beforePiece = await page.evaluate(
      (uid) => window.__TEST__?.listPieces().find((piece) => piece.uid === uid),
      rockUID,
    )
    const beforeCamera = await page.evaluate(
      () => window.__TEST__?.cameraPose() ?? null,
    )
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ ...start, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: start.x + 12, y: start.y, id: 1 }],
    })
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().drag?.state))
      .toBe('dragging')
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 2, y: viewport.height / 2, id: 1 }],
    })
    await expect
      .poll(async () => page.evaluate(() => window.__TEST__?.cameraPose()))
      .not.toEqual(beforeCamera)

    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchCancel',
      touchPoints: [],
    })
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().drag))
      .toBeNull()
    expect(
      await page.evaluate(
        (uid) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === uid),
        rockUID,
      ),
    ).toEqual(beforePiece)
    const cameraAfterCancel = await waitForStillCamera(page)
    expect(cameraAfterCancel).not.toBeNull()
    await cdp.detach()
  } finally {
    await context.close()
  }
})
