import {
  expect,
  findPieceUid,
  FIXTURE_URL,
  setPen,
  test,
  waitForAppReady,
  waitForStillMap,
} from './fixtures'
import { openSettingsTab } from './settings'

test('phone touch pans and pinches without placing a piece', async ({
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
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    const settings = await openSettingsTab(page, '3D View')
    await expect(
      settings.getByRole('combobox', { name: 'Camera mode' }),
    ).toContainText("Bird's eye")
    await settings.getByRole('combobox', { name: 'Camera mode' }).click()
    await page.getByRole('option', { name: 'Free camera' }).click()
    await page.reload()
    await waitForAppReady(page)
    const restoredSettings = await openSettingsTab(page, '3D View')
    await expect(
      restoredSettings.getByRole('combobox', { name: 'Camera mode' }),
    ).toContainText('Free camera')
    await restoredSettings
      .getByRole('combobox', { name: 'Camera mode' })
      .click()
    await page.getByRole('option', { name: "Bird's eye" }).click()
    await restoredSettings
      .getByRole('button', { name: 'Close settings' })
      .click()
    await waitForAppReady(page)
    await setPen(page, 'gn', 1)
    const point = await page.evaluate(
      () =>
        window.__TEST__?.screenPosOfHex({ q: 1, r: 1, altitude: 0 }) ?? null,
    )
    const bounds = await page.locator('canvas').first().boundingBox()
    const countBeforeTap = await page.evaluate(
      () => window.__TEST__?.snapshot().pieceCount,
    )
    if (!bounds || !point || countBeforeTap === undefined)
      throw new Error('Touch target unavailable')
    const x = bounds.x + point.x
    const y = bounds.y + point.y
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
      .toBe(countBeforeTap + 1)
    const before = await page.evaluate(() => ({
      camera: window.__TEST__?.cameraPose(),
      count: window.__TEST__?.snapshot().pieceCount,
    }))
    if (!before.camera) throw new Error('Camera pose unavailable')
    // The new piece is selected, so a finger on it would drag it. Pan and
    // pinch from empty table instead.
    const emptyPoint = await page.evaluate(
      () =>
        window.__TEST__?.screenPosOfHex({ q: 1, r: 4, altitude: 0 }) ?? null,
    )
    if (!emptyPoint) throw new Error('Empty table is not on screen')
    const panX = bounds.x + emptyPoint.x
    const panY = bounds.y + emptyPoint.y
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: panX, y: panY, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: panX + 50, y: panY + 30, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(
        async () =>
          (await page.evaluate(() => window.__TEST__?.cameraPose()))?.target,
      )
      .not.toEqual(before.camera.target)
    await waitForAppReady(page)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(before.count)
    const moved = await page.evaluate(() => window.__TEST__?.cameraPose())
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: panX - 25, y: panY, id: 1 },
        { x: panX + 25, y: panY, id: 2 },
      ],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: panX - 70, y: panY, id: 1 },
        { x: panX + 25, y: panY, id: 2 },
      ],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(
        async () =>
          (await page.evaluate(() => window.__TEST__?.cameraPose()))?.zoom,
      )
      .not.toBe(moved?.zoom)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(before.count)
  } finally {
    await context.close()
  }
})

test('a second finger cancels a selected-piece touch drag without dropping', async ({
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
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await setPen(page, 'select', 0)
    await waitForStillMap(page)
    const uid = await findPieceUid(page, {
      inventoryID: 'g1',
      q: 0,
      r: 2,
    })
    const point = await page.evaluate(
      (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
      uid,
    )
    const bounds = await page.locator('canvas').first().boundingBox()
    if (!point || !bounds) throw new Error('Touch target unavailable')
    const x = bounds.x + point.x
    const y = bounds.y + point.y
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toContain(uid)
    const before = await page.evaluate(
      (pieceUID) =>
        window.__TEST__?.listPieces().find((piece) => piece.uid === pieceUID),
      uid,
    )
    const countBefore = await page.evaluate(
      () => window.__TEST__?.snapshot().pieceCount,
    )
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + 20, y, id: 1 }],
    })
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().drag?.state))
      .toBe('dragging')
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: x + 20, y, id: 1 },
        { x: x + 60, y, id: 2 },
      ],
    })
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().drag))
      .toBeNull()
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(() =>
        page.evaluate(
          (pieceUID) =>
            window.__TEST__
              ?.listPieces()
              .find((piece) => piece.uid === pieceUID),
          uid,
        ),
      )
      .toMatchObject({
        pieceCoords: before?.pieceCoords,
        altitude: before?.altitude,
        rotation: before?.rotation,
      })
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(countBefore)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().drag),
    ).toBeNull()

    const emptyPoint = await page.evaluate(
      () =>
        window.__TEST__?.screenPosOfHex({
          q: 1,
          r: 1,
          altitude: 0,
        }) ?? null,
    )
    const cameraBeforePan = await page.evaluate(() =>
      window.__TEST__?.cameraPose(),
    )
    if (!emptyPoint || !cameraBeforePan)
      throw new Error('Pan target unavailable')
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        {
          x: bounds.x + emptyPoint.x,
          y: bounds.y + emptyPoint.y,
          id: 1,
        },
      ],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        {
          x: bounds.x + emptyPoint.x + 30,
          y: bounds.y + emptyPoint.y + 20,
          id: 1,
        },
      ],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect
      .poll(
        async () =>
          (await page.evaluate(() => window.__TEST__?.cameraPose()))?.target,
      )
      .not.toEqual(cameraBeforePan.target)
  } finally {
    await context.close()
  }
})

test('movement and pointer cancellation cancel a long press without painting', async ({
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
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await setPen(page, 'gn', 1)
    const uid = await findPieceUid(page, {
      inventoryID: 'g1',
      q: 0,
      r: 2,
    })
    const point = await page.evaluate(
      (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
      uid,
    )
    const bounds = await page.locator('canvas').first().boundingBox()
    const countBefore = await page.evaluate(
      () => window.__TEST__?.snapshot().pieceCount,
    )
    if (!point || !bounds || countBefore === undefined)
      throw new Error('Touch target unavailable')
    const x = bounds.x + point.x
    const y = bounds.y + point.y
    const cdp = await context.newCDPSession(page)
    const menu = page.getByRole('menu', {
      name: 'Piece selection actions',
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await page.waitForTimeout(600)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + 20, y, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect(menu).toBeHidden()
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(countBefore)

    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await page.waitForTimeout(600)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchCancel',
      touchPoints: [],
    })
    await expect(menu).toBeHidden()
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(countBefore)

    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await page.waitForTimeout(600)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x, y, id: 1 },
        { x: x + 40, y, id: 2 },
      ],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect(menu).toBeHidden()
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(countBefore)
  } finally {
    await context.close()
  }
})

test('long-pressing a piece opens its selection actions', async ({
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
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await setPen(page, 'select', 0)
    const uid = await findPieceUid(page, {
      inventoryID: 'g1',
      q: 0,
      r: 2,
    })
    const point = await page.evaluate(
      (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
      uid,
    )
    const bounds = await page.locator('canvas').first().boundingBox()
    if (!point || !bounds) throw new Error('Touch target unavailable')
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: bounds.x + point.x, y: bounds.y + point.y, id: 1 }],
    })
    const menu = page.getByRole('menu', {
      name: 'Piece selection actions',
    })
    await expect(menu).toBeHidden()
    await page.waitForTimeout(600)
    await expect(menu).toBeHidden()
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect(menu).toBeVisible()
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    ).toContain(uid)
    await menu
      .getByRole('menuitem', { name: 'Select same type', exact: true })
      .click()
    await expect(menu).toBeHidden()
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toContain(uid)
  } finally {
    await context.close()
  }
})
