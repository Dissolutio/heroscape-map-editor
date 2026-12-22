import {
  expect,
  findPieceUid,
  FIXTURE_URL,
  setPen,
  test,
  waitForAppReady,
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
    ).toContainText("Bird's eye (Models)")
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
    await page.getByRole('option', { name: "Bird's eye (Models)" }).click()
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
    const before = await page.evaluate(() => ({
      camera: window.__TEST__?.cameraPose(),
      count: window.__TEST__?.snapshot().pieceCount,
    }))
    if (!bounds || !point || !before.camera)
      throw new Error('Touch target unavailable')
    const x = bounds.x + point.x
    const y = bounds.y + point.y
    const cdp = await context.newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + 50, y: y + 30, id: 1 }],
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
        { x: x - 25, y, id: 1 },
        { x: x + 25, y, id: 2 },
      ],
    })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [
        { x: x - 70, y, id: 1 },
        { x: x + 25, y, id: 2 },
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
    await expect(
      page.getByRole('menu', { name: 'Piece selection actions' }),
    ).toBeVisible()
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await expect(
      page.getByRole('menu', { name: 'Piece selection actions' }),
    ).toBeVisible()
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    ).toContain(uid)
  } finally {
    await context.close()
  }
})
