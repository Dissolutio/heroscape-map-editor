import { openSettingsTab } from './settings'
import {
  clickHex,
  clickPiece,
  expect,
  findPieceUid,
  saveEvidence,
  setPen,
  startDrag,
  test,
  waitForAppReady,
} from './fixtures'

const snapshot = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__TEST__?.snapshot())

// These tests drive the page clock through many seconds of frames. With
// lights and shadows on (the default since lighting step 1), each frame
// renders a shadow map in software WebGL and the fast-forwards take minutes.
// The action log doesn't depend on lighting, so run these with lights off.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('lightingStep1Migration', '1')
    localStorage.setItem(
      'settings',
      JSON.stringify({ v: 1, values: { isLightsAndShadowsRender: false } }),
    )
  })
  // The shared fixture has already opened the page; reload so the settings
  // above apply.
  await page.reload()
  await waitForAppReady(page)
})

test('phone action log collapses, pulses on actions, and toggles by tap', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.evaluate(() => window.__TEST__?.seedActionLog(1))

  const indicator = page.locator('.action-log__toggle')
  await expect(indicator).toHaveAttribute('aria-expanded', 'false')
  await expect(indicator).toHaveAccessibleName('Show action log')
  await expect(page.locator('.action-log__dot')).toHaveCSS('width', '8px')
  await expect(page.locator('.action-log__dot')).toHaveCSS(
    'background-color',
    'rgb(184, 245, 165)',
  )
  await expect(page.locator('.action-log__dot')).toHaveClass(
    /action-log__dot--pulse/,
  )
  await expect(page.locator('.action-log__dot')).toHaveCSS(
    'animation-iteration-count',
    '1',
  )
  await expect(page.getByRole('log')).toBeHidden()
  await indicator.hover()
  await expect(indicator).toHaveAttribute('aria-expanded', 'false')
  await indicator.click()
  await expect(indicator).toHaveAttribute('aria-expanded', 'true')
  await expect(indicator).toHaveAccessibleName('Close action log')
  await expect(page.getByRole('log')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(indicator).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByRole('log')).toBeHidden()
  await indicator.click()
  await page.mouse.click(1, 1)
  await expect(indicator).toHaveAttribute('aria-expanded', 'false')

  await page.setViewportSize({ width: 844, height: 390 })
  await page.evaluate(() => window.__TEST__?.seedActionLog(1))
  await expect(indicator).toHaveAttribute('aria-expanded', 'false')
  await expect(page.locator('.action-log__dot')).toHaveClass(
    /action-log__dot--pulse/,
  )
  await expect(page.getByRole('log')).toBeHidden()
  await indicator.click()
  await expect(indicator).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByRole('log')).toBeVisible()
  await indicator.click()
  await expect(indicator).toHaveAttribute('aria-expanded', 'false')

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.evaluate(() => window.__TEST__?.seedActionLog(1))
  await expect(indicator).toHaveAccessibleName('Show action log')
  await indicator.hover()
  await expect(indicator).toHaveAttribute('aria-expanded', 'false')
  await indicator.click()
  await expect(indicator).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(indicator).toHaveAttribute('aria-expanded', 'false')
})

test('logs placement, drag, and undo without blocking the editor', async ({
  page,
}) => {
  await setPen(page, 'g', 1)
  await clickHex(page, { q: 3, r: 2, altitude: 0 })

  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 3,
    r: 2,
  })
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toEqual([])
  await expect(page.locator('.action-log')).toHaveCSS('pointer-events', 'none')
  await page.getByRole('button', { name: 'Show action log' }).click()
  const log = page.getByRole('log')
  await expect(log).toContainText('Placed 1-hex Grass')

  await setPen(page, 'select', 0)
  await clickPiece(page, uid)
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([uid])
  await startDrag(page, uid, { q: 4, r: 2, altitude: 0 })
  await expect
    .poll(async () => (await snapshot(page))?.drag?.state)
    .toBe('dragging')
  await page.mouse.up()
  await page.getByRole('button', { name: 'Show action log' }).click()
  await expect(log).toContainText('Moved 1-hex Grass')

  await page.getByRole('button', { name: /^Undo \(/ }).click()
  await page.getByRole('button', { name: 'Show action log' }).click()
  await expect(log).toContainText('Undid: Moved 1-hex Grass')

  const collapse = page.getByRole('button', { name: 'Close action log' })
  await expect(collapse).toHaveAttribute('aria-expanded', 'true')
  await expect(page.locator('.action-log')).toHaveCSS('pointer-events', 'auto')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect
    .poll(() =>
      page
        .locator('.action-log__row')
        .last()
        .evaluate((element) => getComputedStyle(element).animationName),
    )
    .toBe('action-log-reduced-fade')

  await openSettingsTab(page, '3D View')
  const actionLogSwitch = page.getByRole('checkbox', {
    name: 'Show action log',
  })
  await expect(actionLogSwitch).toBeChecked()
  await expect(page.locator('.action-log')).toBeVisible()
  await actionLogSwitch.uncheck()
  await expect(page.locator('.action-log')).toHaveCount(0)
  await actionLogSwitch.check()
  await expect(page.locator('.action-log')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Show action log' }),
  ).toBeVisible()

  const selectedBeforeOrbit = (await snapshot(page))?.selectedPieceIDs
  const beforeOrbit = await page.evaluate(() => window.__TEST__?.cameraPose())
  const canvas = page.locator('canvas').first()
  const bounds = await canvas.boundingBox()
  if (!bounds) throw new Error('Canvas is not visible')
  const start = {
    x: bounds.x + bounds.width * 0.25,
    y: bounds.y + bounds.height * 0.8,
  }
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  for (let step = 1; step <= 8; step += 1) {
    await page.mouse.move(start.x + step * 15, start.y - step * 6)
  }
  await page.mouse.up()
  await expect
    .poll(async () => page.evaluate(() => window.__TEST__?.cameraPose()))
    .not.toEqual(beforeOrbit)
  // Releasing a camera drag is not a click: the selection stays as it was.
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual(selectedBeforeOrbit)
  if (selectedBeforeOrbit?.includes(uid)) await clickPiece(page, uid)
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([])
  await clickPiece(page, uid)
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([uid])

  await page.evaluate(() => window.__TEST__?.seedActionLog(12))
  await page.getByRole('button', { name: 'Show action log' }).click()
  const list = page.locator('.action-log__list')
  await expect(list.locator('.action-log__row')).toHaveCount(12)
  const listBounds = await list.boundingBox()
  if (!listBounds) throw new Error('Expanded action log is not visible')
  const cameraBeforeWheel = await page.evaluate(() =>
    window.__TEST__?.cameraPose(),
  )
  await expect
    .poll(async () => list.evaluate((element) => element.scrollTop))
    .toBeGreaterThan(0)
  const scrollTopBefore = await list.evaluate((element) => element.scrollTop)
  expect(scrollTopBefore).toBeGreaterThan(0)
  await page.mouse.move(
    listBounds.x + listBounds.width / 2,
    listBounds.y + listBounds.height / 2,
  )
  await page.mouse.wheel(0, -160)
  await expect
    .poll(async () => list.evaluate((element) => element.scrollTop))
    .toBeLessThan(scrollTopBefore)
  await expect
    .poll(async () => page.evaluate(() => window.__TEST__?.cameraPose()))
    .toEqual(cameraBeforeWheel)

  await page.evaluate(() => window.__TEST__?.setLookBackgroundColor('#222222'))
  await waitForAppReady(page)
  await saveEvidence(page, 'action-log-dark-expanded', {
    animations: 'disabled',
  })
  await page.evaluate(() => window.__TEST__?.setLookBackgroundColor('#f7edf0'))
  await waitForAppReady(page)
  await saveEvidence(page, 'action-log-light-expanded', {
    animations: 'disabled',
  })

  await page.getByRole('button', { name: 'Close action log' }).click()
  await expect(page.locator('.action-log')).toHaveCSS('pointer-events', 'none')
  await saveEvidence(page, 'action-log-light-collapsed', {
    animations: 'disabled',
  })
  await page.evaluate(() => window.__TEST__?.setLookBackgroundColor('#222222'))
  await waitForAppReady(page)
  await saveEvidence(page, 'action-log-dark-collapsed', {
    animations: 'disabled',
  })
})

test('keeps the action log hidden until opened and preserves history while open', async ({
  page,
}) => {
  const startTime = new Date()
  await page.clock.install({ time: startTime })
  await page.clock.pauseAt(new Date(startTime.getTime() + 1_000))
  await page.evaluate(() => window.__TEST__?.seedActionLog(1))

  const log = page.getByRole('log')
  const row = log.locator('.action-log__row')
  await expect(row).toHaveCount(0)

  await page.clock.runFor(5_000)
  await page.getByRole('button', { name: 'Show action log' }).click()
  await expect(row).toHaveCount(1)
  await page.clock.runFor(4_000)
  await expect(row).toHaveCount(1)

  await page.getByRole('button', { name: 'Close action log' }).click()
  await expect(row).toHaveCount(0)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => window.__TEST__?.seedActionLog(1))
  const reducedMotionRow = log.locator('.action-log__row')
  await page.getByRole('button', { name: 'Show action log' }).click()
  await expect(reducedMotionRow).toHaveCount(2)
  await expect(page.locator('.action-log__dot')).toHaveCSS(
    'animation-name',
    'none',
  )
})

test('action log selection recall works when the log is opened', async ({
  page,
}) => {
  await waitForAppReady(page)
  await setPen(page, 'g', 1)
  await clickHex(page, { q: 3, r: 2, altitude: 0 })

  await page.getByRole('button', { name: 'Show action log' }).click()
  const recall = page.getByRole('button', {
    name: 'Recall selection: 1-hex Grass',
  })
  await expect(recall).toBeEnabled()
  await recall.click()
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toHaveLength(1)
})

test('placement hotkeys rotate the preview and the action log restores selection', async ({
  page,
}) => {
  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, uid)
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([uid])

  await page.keyboard.press('g')
  await expect.poll(async () => (await snapshot(page))?.activeMode).toBe('g')
  await expect.poll(async () => (await snapshot(page))?.penMode).toBe('select')
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([])
  await page.getByRole('button', { name: /Active Piece .*Grass/ }).dblclick()
  await expect.poll(async () => (await snapshot(page))?.penMode).toBe('g')
  const beforeRotation = await snapshot(page)
  const pieceBefore = await page.evaluate(
    (pieceUID) =>
      window.__TEST__?.listPieces().find((piece) => piece.uid === pieceUID)
        ?.rotation,
    uid,
  )

  await page.keyboard.press('q')

  await expect
    .poll(async () =>
      page.evaluate(
        () => window.__TEST__?.snapshot().placementPreview?.rotation,
      ),
    )
    .not.toBe(beforeRotation?.placementPreview?.rotation)
  await expect
    .poll(async () =>
      page.evaluate(
        (pieceUID) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === pieceUID)
            ?.rotation,
        uid,
      ),
    )
    .toBe(pieceBefore)

  const recall = page.getByRole('button', {
    name: 'Recall selection: 1 piece',
  })
  await page.getByRole('button', { name: 'Show action log' }).click()
  await expect(recall).toBeEnabled()
  await page.mouse.move(0, 0)
  await recall.click()

  await expect.poll(async () => (await snapshot(page))?.penMode).toBe('select')
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([uid])
})
