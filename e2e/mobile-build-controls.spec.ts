import { buildDock, openBuildPicker } from './build-tools'
import {
  clickPiece,
  expect,
  findPieceUid,
  FIXTURE_URL,
  pickFromMenu,
  test,
  waitForAppReady,
} from './fixtures'
import { openSettingsTab } from './settings'

test('mobile picker retains its selection through collapse and Settings', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)

  const dock = buildDock(page)
  await expect(
    dock.getByRole('heading', { name: 'Build dock', exact: true }),
  ).toHaveCount(0)
  const handle = dock.getByRole('button', { name: 'Build picker' })
  await expect(handle).toHaveAttribute('aria-expanded', 'false')
  await openBuildPicker(page)
  await openBuildPicker(page)
  await expect(handle).toHaveAttribute('aria-expanded', 'true')

  await dock.getByRole('combobox', { name: 'Pen Mode' }).click()
  await pickFromMenu(page, /^Sand \[/)
  const size = dock.getByRole('button', { name: '2, 2-hex sized piece' })
  await size.click()
  await handle.focus()
  await page.keyboard.press('Space')
  await expect(handle).toHaveAttribute('aria-expanded', 'false')
  await expect(handle).toContainText('Sand')

  await openSettingsTab(page, 'General')
  await expect(dock).toBeHidden()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await openBuildPicker(page)
  await expect(size).toHaveAttribute('aria-pressed', 'true')
})

test('mobile picker preserves the objective marker draft', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const dock = await openBuildPicker(page)
  await dock.getByRole('combobox', { name: 'Pen Mode' }).click()
  await pickFromMenu(page, 'Objective Marker')
  await dock.getByRole('button', { name: '2-hex marker' }).click()
  await dock
    .getByRole('combobox', { name: 'Objective marker name' })
    .fill('Hill')
  const handle = dock.getByRole('button', { name: 'Build picker' })
  await handle.click()
  await expect(handle).toContainText('Objective Marker')
  await openBuildPicker(page)
  await expect(
    dock.getByRole('button', { name: '2-hex marker' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(
    dock.getByRole('combobox', { name: 'Objective marker name' }),
  ).toHaveValue('Hill')
})

test('mobile controls switch at 600 pixels', async ({ page }) => {
  await page.setViewportSize({ width: 599, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const dock = buildDock(page)
  const handle = dock.getByRole('button', { name: 'Build picker' })
  await expect(handle).toBeVisible()
  await expect(
    dock.getByRole('spinbutton', { name: 'Viewing level' }),
  ).toBeHidden()
  await expect(
    page.getByRole('status', { name: 'Viewing level' }),
  ).toBeVisible()
  await page.setViewportSize({ width: 600, height: 844 })
  await expect(handle).toBeHidden()
  await expect(
    page.getByRole('spinbutton', { name: 'Viewing level' }),
  ).toBeVisible()
  await expect(dock.getByRole('combobox', { name: 'Pen Mode' })).toBeVisible()
  await expect(
    page.getByRole('toolbar', { name: 'Mobile build actions' }),
  ).toBeHidden()
})

test('touch screens use large level steppers outside the phone layout', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: 'http://localhost:5173',
    hasTouch: true,
    viewport: { width: 800, height: 900 },
  })
  const page = await context.newPage()
  try {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)

    const stepper = page.getByRole('group', { name: 'Viewing level' })
    const level = stepper.getByRole('status', { name: 'Viewing level' })
    const down = stepper.getByRole('button', { name: 'Level Down' })
    await expect(
      page.getByRole('spinbutton', { name: 'Viewing level' }),
    ).toBeHidden()
    await expect(stepper).toBeVisible()
    const initialLevel = await level.textContent()
    await down.click()
    await expect(level).not.toHaveText(initialLevel ?? '')
    const bounds = await down.boundingBox()
    if (!bounds) throw new Error('Level control is not visible')
    expect(bounds.width).toBeGreaterThanOrEqual(44)
    expect(bounds.height).toBeGreaterThanOrEqual(44)
  } finally {
    await context.close()
  }
})

test('touch screens hide hotkey hints until keyboard use', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: 'http://localhost:5173',
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  try {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await expect(page.locator('[data-hotkey-hints]')).toHaveAttribute(
      'data-hotkey-hints',
      'hidden',
    )

    const dock = await openBuildPicker(page)
    await dock.getByRole('combobox', { name: 'Pen Mode' }).click()
    const hint = page.getByText(/\[[A-Z]/).first()
    await expect(hint).toHaveCount(0)

    await page.keyboard.down('Shift')
    await expect(hint).toBeVisible()
    await page.keyboard.up('Shift')
    await expect(page.locator('[data-hotkey-hints]')).toHaveAttribute(
      'data-hotkey-hints',
      'visible',
    )
  } finally {
    await context.close()
  }
})

test('mobile quick actions rotate, place, undo, and redo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const dock = await openBuildPicker(page)
  const actions = page.getByRole('toolbar', { name: 'Mobile build actions' })
  const rotate = actions.getByRole('button', { name: 'Rotate Piece' })
  await expect(rotate).toBeDisabled()
  await dock.getByRole('combobox', { name: 'Pen Mode' }).click()
  await pickFromMenu(page, /^Sand \[/)
  await dock.getByRole('button', { name: 'Build picker' }).click()
  await expect(rotate).toBeEnabled()
  await expect(rotate).toContainText('Rotate')
  await rotate.click()
  const level = await page.evaluate(
    () => window.__TEST__?.snapshot().viewingLevel,
  )
  await actions.getByRole('button', { name: 'Level Down' }).click()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
    .toBeLessThan(level ?? 0)
  await actions.getByRole('button', { name: 'Level Up' }).click()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
    .toBe(level)

  const grass = await findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 })
  const beforePieces = await page.evaluate(() => window.__TEST__?.listPieces())
  const before = beforePieces?.length ?? 0
  await clickPiece(page, grass)
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
    .toBe(before + 1)
  const afterPieces = await page.evaluate(() => window.__TEST__?.listPieces())
  const placed = afterPieces?.find(
    (piece) =>
      !beforePieces?.some((beforePiece) => beforePiece.uid === piece.uid),
  )
  expect(placed?.rotation).toBe(1)
  await actions.getByRole('button', { name: /^Undo/ }).click()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
    .toBe(before)
  await actions.getByRole('button', { name: /^Redo/ }).click()
  await expect
    .poll(() =>
      page.evaluate(
        (uid) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === uid)
            ?.rotation,
        placed?.uid,
      ),
    )
    .toBe(placed?.rotation)
})

test('portrait selected-piece readout collapses above quick actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)

  const grass = await findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 })
  await clickPiece(page, grass)

  const readout = page.getByTestId('selected-piece-readout')
  const toggle = readout.getByRole('button', {
    name: 'Selected piece details',
  })
  const actions = page.getByRole('toolbar', { name: 'Mobile build actions' })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  const readoutBounds = await readout.boundingBox()
  const actionsBounds = await actions.boundingBox()
  if (!readoutBounds || !actionsBounds)
    throw new Error('Missing selected-piece readout or quick actions')
  expect(readoutBounds.height).toBeLessThanOrEqual(48)
  expect(readoutBounds.y + readoutBounds.height).toBeLessThanOrEqual(
    actionsBounds.y,
  )

  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(
    readout.getByRole('button', { name: 'Use selected piece as pen' }),
  ).toBeVisible()
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
})

test('short landscape layout keeps the dock and selected piece visible', async ({
  page,
}) => {
  await page.setViewportSize({ width: 844, height: 500 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)

  const dock = buildDock(page)
  const actions = page.getByRole('toolbar', { name: 'Mobile build actions' })
  await expect(dock).toBeVisible()
  await expect(actions).toBeVisible()
  await expect(actions.getByRole('button', { name: /^Undo/ })).toBeVisible()
  await expect(actions.getByRole('button', { name: /^Redo/ })).toBeVisible()
  await expect(
    actions.getByRole('button', { name: 'Level Down' }),
  ).toBeVisible()
  await expect(actions.getByRole('button', { name: 'Level Up' })).toBeVisible()

  const camera = page.getByRole('group', { name: 'Camera controls' })
  const zoomButton = camera.getByRole('button', { name: 'Zoom to map' })
  const cameraBounds = await zoomButton.boundingBox()
  if (!cameraBounds) throw new Error('Camera action is not visible')
  expect(cameraBounds.width).toBeLessThanOrEqual(40)

  const grass = await findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 })
  await clickPiece(page, grass)
  const readout = page.getByTestId('selected-piece-readout')
  await expect(
    readout.getByRole('button', { name: 'Selected piece details' }),
  ).toBeVisible()
  const readoutBounds = await readout.boundingBox()
  if (!readoutBounds) throw new Error('Selected piece is not visible')
  expect(readoutBounds.height).toBeLessThanOrEqual(48)
})

test('sheet gestures belong to their starting surface', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const handle = buildDock(page).getByRole('button', { name: 'Build picker' })
  const pointer = (id: number, x: number, y: number) => ({
    pointerId: id,
    pointerType: 'touch',
    isPrimary: id === 1,
    clientX: x,
    clientY: y,
    bubbles: true,
  })

  await handle.dispatchEvent('pointerdown', pointer(1, 100, 700))
  await page.evaluate(
    (event) => {
      window.dispatchEvent(new PointerEvent('pointerup', event))
    },
    pointer(1, 100, 630),
  )
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await handle.dispatchEvent('pointerdown', pointer(1, 100, 630))
  await page.evaluate(
    (event) => {
      window.dispatchEvent(new PointerEvent('pointercancel', event))
    },
    pointer(1, 100, 700),
  )
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await handle.dispatchEvent('pointerdown', pointer(1, 100, 630))
  await page.evaluate(
    (event) => {
      window.dispatchEvent(new PointerEvent('pointerdown', event))
    },
    pointer(2, 110, 630),
  )
  await page.evaluate(
    (event) => {
      window.dispatchEvent(new PointerEvent('pointerup', event))
    },
    pointer(1, 100, 700),
  )
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await page
    .locator('canvas[data-engine]')
    .dispatchEvent('pointerdown', pointer(1, 100, 200))
  await page.evaluate(
    (event) => {
      window.dispatchEvent(new PointerEvent('pointerup', event))
    },
    pointer(1, 100, 700),
  )
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await handle.dispatchEvent('pointerdown', pointer(1, 100, 630))
  await page.evaluate(
    (event) => {
      window.dispatchEvent(new PointerEvent('pointerup', event))
    },
    pointer(1, 100, 700),
  )
  await expect(handle).toHaveAttribute('aria-expanded', 'false')
})
