import { buildDock, openBuildPicker, pickPieceByName } from './build-tools'
import {
  clickPiece,
  clickPieceAndExpectSelected,
  clickHex,
  expect,
  findPieceUid,
  FIXTURE_URL,
  mapUrl,
  pickFromMenu,
  setPen,
  startDrag,
  test,
  waitForAppReady,
  waitForStillMap,
} from './fixtures'
import { openSettingsTab } from './settings'
import { FIXTURE_HEX_MAP } from './fixture-map'
import { Pieces } from '../src/types'

async function tapPiece(
  page: import('@playwright/test').Page,
  uid: string,
  expectedSelected = true,
) {
  await waitForStillMap(page)
  const point = await page.evaluate(
    (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
    uid,
  )
  if (!point) throw new Error(`Piece ${uid} is not on screen`)
  await page.locator('canvas[data-engine]').tap({ position: point })
  await expect
    .poll(() =>
      page.evaluate(
        (id) => window.__TEST__?.snapshot().selectedPieceIDs.includes(id),
        uid,
      ),
    )
    .toBe(expectedSelected)
}

async function tapHex(
  page: import('@playwright/test').Page,
  hex: { q: number; r: number; altitude: number },
) {
  await waitForStillMap(page)
  const point = await page.evaluate(
    (target) => window.__TEST__?.screenPosOfHex(target) ?? null,
    hex,
  )
  if (!point) throw new Error(`Hex ${JSON.stringify(hex)} is not on screen`)
  await page.locator('canvas[data-engine]').tap({ position: point })
}

async function setBirdsEyeAtLevel(
  page: import('@playwright/test').Page,
  level: number,
) {
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: "Bird's eye" }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
  let currentLevel =
    (await page.evaluate(() => window.__TEST__?.snapshot().viewingLevel)) ?? 0
  while (currentLevel !== level) {
    const nextLevel = currentLevel < level ? currentLevel + 1 : currentLevel - 1
    await page.keyboard.press(currentLevel < level ? 'PageUp' : 'PageDown')
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(nextLevel)
    currentLevel = nextLevel
  }
}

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

  await pickPieceByName(page, 'Sand')
  await dock.locator('[data-family=Land]').click()
  const size = dock.locator('[data-stock=s2]')
  await size.dblclick()
  await openBuildPicker(page)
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

for (const viewport of [
  { width: 360, height: 640 },
  { width: 800, height: 360 },
]) {
  test.describe(`phone dock at ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, hasTouch: true })

    test('keeps the map fixed as the dock changes', async ({ page }) => {
      await page.goto(FIXTURE_URL)
      await waitForAppReady(page)
      await waitForStillMap(page)
      const target = { q: 3, r: 2, altitude: 0 }
      const screenPosition = () =>
        page.evaluate((hex) => {
          const canvas = document.querySelector('canvas[data-engine]')
          const point = window.__TEST__?.screenPosOfHex(hex)
          if (!canvas || !point) return null
          const bounds = canvas.getBoundingClientRect()
          return {
            canvas: [bounds.top, bounds.left, bounds.width, bounds.height],
            point,
          }
        }, target)
      const initial = await screenPosition()
      if (!initial) throw new Error('Target hex is off screen')

      await pickPieceByName(page, 'Cannon')
      await waitForStillMap(page)
      expect(await screenPosition()).toEqual(initial)
      await pickPieceByName(page, 'Sand')
      await buildDock(page).locator('[data-family=Land]').tap()
      await expect(buildDock(page).locator('[data-stock=s2]')).toBeVisible()
      await waitForStillMap(page)
      expect(await screenPosition()).toEqual(initial)

      await setPen(page, 'select', 0)
      const selectedUID = await findPieceUid(
        page,
        viewport.width === 360
          ? {
              inventoryID: Pieces.rock1,
              q: 1,
              r: 2,
              altitude: 1,
            }
          : {
              inventoryID: Pieces.grass1,
              q: 0,
              r: 2,
            },
      )
      await tapPiece(page, selectedUID)
      await expect(page.getByTestId('selected-piece-toolbox')).toBeVisible()
      const viewingLevel = page.getByRole('status', {
        name: 'Viewing level',
      })
      await expect(viewingLevel).toBeVisible()
      const levelBounds = await viewingLevel.boundingBox()
      const dockBounds = await buildDock(page).boundingBox()
      if (!levelBounds || !dockBounds)
        throw new Error('Viewing level or build dock is not visible')
      expect(levelBounds.y + levelBounds.height).toBeLessThanOrEqual(
        dockBounds.y + dockBounds.height,
      )
      await waitForStillMap(page)
      expect(await screenPosition()).toEqual(initial)
      await page
        .getByTestId('selected-piece-toolbox')
        .getByRole('button', { name: 'Done' })
        .click()
      await expect(page.getByTestId('selected-piece-toolbox')).toHaveCount(0)
      await waitForStillMap(page)
      expect(await screenPosition()).toEqual(initial)
    })
  })
}

test.describe('phone multi-select', () => {
  test.use({ viewport: { width: 360, height: 640 }, hasTouch: true })

  test('adds and removes pieces, ignores empty taps, and keeps the Active Piece', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await setBirdsEyeAtLevel(page, 1)
    await setPen(page, Pieces.cannon, 1, 3)
    const before = await page.evaluate(() => window.__TEST__?.snapshot())
    const select = page.getByRole('button', { name: 'Multi-select' })
    await page.getByText('Stop painting', { exact: true }).tap()
    await expect(select).toHaveCount(0)
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().penMode))
      .toBe('select')

    const first = await findPieceUid(page, {
      inventoryID: Pieces.grass1,
      q: 0,
      r: 2,
    })
    const second = await findPieceUid(page, {
      inventoryID: Pieces.grass1,
      q: 2,
      r: 2,
    })
    await tapPiece(page, first)
    await expect(select).toHaveAttribute('aria-pressed', 'false')
    await select.tap()
    await expect(select).toHaveAttribute('aria-pressed', 'true')
    await tapPiece(page, second)
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toEqual([first, second])
    const toolbox = page.getByTestId('selected-piece-toolbox')
    await expect(toolbox).toContainText('2 pieces selected')
    await expect(select).toHaveAttribute('aria-pressed', 'true')
    await expect(toolbox.getByRole('button', { name: 'Another' })).toHaveCount(
      0,
    )
    for (const name of ['Rotate piece', 'Level Up', 'Level Down', 'Delete']) {
      await expect(toolbox.getByRole('button', { name })).toBeVisible()
    }

    await tapPiece(page, first, false)
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toEqual([second])
    await tapHex(page, { q: 3, r: 2, altitude: 0 })
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toEqual([second])
    await tapPiece(page, first)
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toEqual([second, first])

    await toolbox.getByRole('button', { name: 'Done' }).tap()
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toEqual([])
    const afterDone = await page.evaluate(() => window.__TEST__?.snapshot())
    expect(afterDone?.penMode).toBe('select')
    expect(afterDone?.activeMode).toBe(before?.penMode)
    expect(afterDone?.activePieceID).toBe(before?.penPieceID)
    expect(afterDone?.activeSize).toBe(before?.pieceSize)
    expect(afterDone?.penModeRotation).toBe(before?.penModeRotation)

    await tapPiece(page, first)
    const toggle = page.getByRole('button', { name: 'Multi-select' })
    await toggle.tap()
    await expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await toggle.tap()
    await expect(select).toHaveCount(0)
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toEqual([])
    const afterToggle = await page.evaluate(() => window.__TEST__?.snapshot())
    expect(afterToggle?.penMode).toBe('select')
    expect(afterToggle?.activeMode).toBe(before?.penMode)
    expect(afterToggle?.activePieceID).toBe(before?.penPieceID)
    expect(afterToggle?.activeSize).toBe(before?.pieceSize)
    expect(afterToggle?.penModeRotation).toBe(before?.penModeRotation)
  })

  test('opens the move pad over the dock and groups a held move into one undo', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    const selected = (
      await page.evaluate(() =>
        window.__TEST__
          ?.listPieces()
          .slice(0, 1)
          .map((piece) => piece.uid),
      )
    )?.[0]
    if (!selected) throw new Error('The fixture has no pieces to select')
    await page.evaluate(
      (uid) => window.__TEST__?.setSelectedPieceIDs([uid]),
      selected,
    )

    const toolbox = page.getByTestId('selected-piece-toolbox')
    await expect(toolbox.getByRole('button', { name: 'Move' })).toBeVisible()
    await toolbox.getByRole('button', { name: 'Move' }).tap()
    const overlay = page.locator('[data-selected-move-overlay]')
    await expect(
      overlay.getByRole('group', { name: 'Move selected piece' }),
    ).toBeVisible()
    await expect(
      overlay.getByRole('button', { name: 'Close move pad' }),
    ).toBeVisible()
    const coversDock = await page.evaluate(() => {
      const dock = document.querySelector('.pull-dock')?.getBoundingClientRect()
      const pad = document
        .querySelector('[data-selected-move-overlay]')
        ?.getBoundingClientRect()
      return Boolean(
        dock && pad && pad.top <= dock.top && pad.bottom >= dock.bottom,
      )
    })
    expect(coversDock).toBe(true)

    const before = await page.evaluate(() => ({
      piece: window.__TEST__
        ?.listPieces()
        .find((item) =>
          window.__TEST__?.snapshot().selectedPieceIDs.includes(item.uid),
        ),
      undoCount: window.__TEST__?.snapshot().undoCount,
    }))
    const direction = overlay
      .locator('button[aria-label^="Move selected piece 1 hex"]:not(:disabled)')
      .first()
    await direction.hover()
    await page.mouse.down()
    await page.waitForTimeout(750)
    await page.mouse.up()
    const after = await page.evaluate(() => ({
      piece: window.__TEST__
        ?.listPieces()
        .find((item) =>
          window.__TEST__?.snapshot().selectedPieceIDs.includes(item.uid),
        ),
      undoCount: window.__TEST__?.snapshot().undoCount,
    }))
    expect(after.piece?.pieceCoords).not.toEqual(before.piece?.pieceCoords)
    expect(after.undoCount).toBe((before.undoCount ?? 0) + 1)

    const coords = () =>
      page.evaluate(
        (uid) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === uid)
            ?.pieceCoords,
        selected,
      )
    const start = await coords()
    if (!start) throw new Error('The selected piece is gone')
    const back = overlay
      .locator('button[aria-label^="Move selected piece 1 hex"]:not(:disabled)')
      .last()
    await back.tap()
    await expect.poll(coords).not.toEqual(start)
    await page.waitForTimeout(500)
    const end = await coords()
    if (!end) throw new Error('The selected piece is gone')
    // One tap, one hex.
    expect(Math.max(Math.abs(end.q - start.q), Math.abs(end.r - start.r))).toBe(
      1,
    )

    await page.keyboard.press('Escape')
    await expect(
      overlay.getByRole('button', { name: 'Close move pad' }),
    ).toBeHidden()
    await toolbox.getByRole('button', { name: 'Move' }).tap()
    await page.goBack()
    await expect(
      overlay.getByRole('button', { name: 'Close move pad' }),
    ).toBeHidden()
  })
})

test('mobile picker preserves the objective marker draft', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const dock = await openBuildPicker(page)
  await pickPieceByName(page, 'Objective Marker')
  await openBuildPicker(page)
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
  await expect(handle).toBeVisible()
  await expect(
    page.getByRole('spinbutton', { name: 'Viewing level' }),
  ).toBeVisible()
  await expect(dock.getByRole('button', { name: 'Build picker' })).toBeVisible()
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
    await dock.getByRole('button', { name: 'Land', exact: true }).click()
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

test('mobile places, adjusts, deletes, and finishes', {
  tag: '@smoke',
}, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const dock = await openBuildPicker(page)
  const actions = page.getByRole('toolbar', { name: 'Mobile build actions' })
  await pickPieceByName(page, 'Sand')
  await expect(
    dock.getByRole('button', { name: 'Build picker' }),
  ).toHaveAttribute('aria-expanded', 'false')
  const beforePieces = await page.evaluate(() => window.__TEST__?.listPieces())
  await waitForStillMap(page)
  await clickHex(page, { q: 3, r: 2, altitude: 0 })
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs.length),
    )
    .toBe(1)
  const afterPieces = await page.evaluate(() => window.__TEST__?.listPieces())
  const placed = afterPieces?.find(
    (piece) =>
      !beforePieces?.some((beforePiece) => beforePiece.uid === piece.uid),
  )
  if (!placed) throw new Error('First piece was not placed')
  expect(placed.rotation).toBe(0)
  const toolbox = page.getByTestId('selected-piece-toolbox')
  await expect(toolbox).toBeVisible()
  await expect(
    actions.getByRole('button', { name: 'Rotate Piece' }),
  ).toHaveCount(0)

  const initialAltitude = placed?.altitude ?? 0
  await toolbox.getByRole('button', { name: 'Level Up' }).click()
  await expect
    .poll(() =>
      page.evaluate(
        (uid) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === uid)
            ?.altitude,
        placed.uid,
      ),
    )
    .toBe(initialAltitude + 1)
  await toolbox.getByRole('button', { name: 'Level Down' }).click()
  await expect
    .poll(() =>
      page.evaluate(
        (uid) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === uid)
            ?.altitude,
        placed.uid,
      ),
    )
    .toBe(initialAltitude)
  await toolbox.getByRole('button', { name: 'Rotate piece' }).click()
  await expect
    .poll(() =>
      page.evaluate(
        (uid) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === uid)
            ?.rotation,
        placed.uid,
      ),
    )
    .toBe(1)

  await expect(
    toolbox.getByRole('button', { name: 'Place another' }),
  ).toHaveCount(0)
  await expect(toolbox.getByRole('button', { name: 'Move' })).toBeVisible()
  await expect(
    page.getByTestId('selected-piece-toolbox').getByRole('button', {
      name: 'Delete',
    }),
  ).toBeVisible()
  await page
    .getByTestId('selected-piece-toolbox')
    .getByRole('button', {
      name: 'Delete',
    })
    .click()
  await actions.getByRole('button', { name: /^Undo/ }).click()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
    .toBe((beforePieces?.length ?? 0) + 1)
  await actions.getByRole('button', { name: /^Redo/ }).click()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
    .toBe(beforePieces?.length ?? 0)

  await actions.getByRole('button', { name: /^Undo/ }).click()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
    .toBe((beforePieces?.length ?? 0) + 1)
  const doneToolbox = page.getByTestId('selected-piece-toolbox')
  await expect(doneToolbox).toBeVisible()
  await doneToolbox.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByTestId('selected-piece-toolbox')).toHaveCount(0)
  await expect(dock.getByRole('button', { name: 'Build picker' })).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toEqual([])
})

test('portrait selected-piece toolbox replaces the floating readout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)

  const grass = await findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 })
  await clickPiece(page, grass)

  await expect(page.getByTestId('selected-piece-readout')).toHaveCount(0)
  const toolbox = page.getByTestId('selected-piece-toolbox')
  await expect(toolbox).toBeVisible()
  await expect(toolbox).toContainText('Drag the piece on the map')
  for (const name of [
    'Rotate piece',
    'Level Up',
    'Level Down',
    'Move',
    'Delete',
    'Done',
  ]) {
    await expect(toolbox.getByRole('button', { name })).toBeVisible()
  }
  await expect(
    toolbox.getByRole('button', { name: 'Place another' }),
  ).toHaveCount(0)
})

test('phone toolbox selects everything resting on the selected piece', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const map = {
    ...FIXTURE_HEX_MAP,
    id: 'e2e-phone-select-everything-on-top',
    name: 'E2E Phone Select Everything on Top',
    width: 8,
    length: 8,
  }
  await page.goto(mapUrl(map, ['0~0~2~0~g1', '1~0~2~0~g1', '2~0~2~0~g1']))
  await waitForAppReady(page)
  await setBirdsEyeAtLevel(page, 1)
  await setPen(page, 'select', 0)
  const stack = await Promise.all(
    [0, 1, 2].map((altitude) =>
      findPieceUid(page, {
        inventoryID: 'g1',
        q: 0,
        r: 2,
        altitude,
      }),
    ),
  )
  await clickPiece(page, stack[0])

  const action = page
    .getByTestId('selected-piece-toolbox')
    .getByRole('button', { name: 'Select with everything on top' })
  await expect(action).toContainText('Stack')
  await expect(action).toBeEnabled()
  const actions = page.locator('.build-toolbox-actions')
  for (const viewport of [
    { width: 360, height: 640 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport)
    await waitForAppReady(page)
    const height = await actions.evaluate(
      (element) => element.getBoundingClientRect().height,
    )
    expect(height).toBe(44)
  }
  await action.click()
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toEqual(stack)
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
  await expect(dock.getByRole('button', { name: 'Level Down' })).toBeVisible()
  await expect(dock.getByRole('button', { name: 'Level Up' })).toBeVisible()

  const camera = page.getByRole('group', { name: 'Camera controls' })
  const zoomButton = camera.getByRole('button', { name: 'Zoom to map' })
  const cameraBounds = await zoomButton.boundingBox()
  if (!cameraBounds) throw new Error('Camera action is not visible')
  expect(cameraBounds.width).toBeLessThanOrEqual(40)

  await pickPieceByName(page, 'Sand')
  await waitForStillMap(page)
  await clickHex(page, { q: 3, r: 2, altitude: 0 })
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs.length),
    )
    .toBe(1)
  await expect(page.getByTestId('selected-piece-readout')).toHaveCount(0)
  const toolbox = page.getByTestId('selected-piece-toolbox')
  await expect(toolbox).toBeVisible()
  // The toolbox slides in, so give it time to settle inside the dock.
  await expect
    .poll(async () => {
      const [toolboxBounds, dockBounds] = await Promise.all([
        page.getByTestId('selected-piece-toolbox').boundingBox(),
        dock.boundingBox(),
      ])
      if (!toolboxBounds || !dockBounds) return Number.POSITIVE_INFINITY
      return (
        toolboxBounds.y +
        toolboxBounds.height -
        (dockBounds.y + dockBounds.height)
      )
    })
    .toBeLessThanOrEqual(0)
})

test('sheet gestures belong to their starting surface', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const handle = buildDock(page).getByRole('button', { name: 'Build picker' })
  await handle.click()
  const sheet = page.getByRole('region', { name: 'Piece picker' })
  const sendTouch = (surface: typeof sheet, type: string, ys: number[]) =>
    surface.evaluate(
      (target, { type, ys }) => {
        const points = ys.map(
          (clientY, identifier) =>
            new Touch({
              identifier,
              target,
              clientX: 100,
              clientY,
            }),
        )
        target.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            touches: type === 'touchstart' ? points : [],
            changedTouches: points,
          }),
        )
      },
      { type, ys },
    )

  await sendTouch(sheet, 'touchstart', [100])
  await sendTouch(sheet, 'touchcancel', [100])
  await sendTouch(sheet, 'touchend', [200])
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await sendTouch(sheet, 'touchstart', [100, 105])
  await sendTouch(sheet, 'touchend', [200])
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  const canvas = page.locator('canvas[data-engine]')
  await sendTouch(canvas, 'touchstart', [100])
  await sendTouch(canvas, 'touchend', [200])
  await expect(handle).toHaveAttribute('aria-expanded', 'true')
  await sendTouch(sheet, 'touchstart', [100])
  await sendTouch(sheet, 'touchend', [200])
  await expect(handle).toHaveAttribute('aria-expanded', 'false')
})

test("the phone toolbox moves pieces to exact levels in Bird's eye and says why they are amber", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await pickFromMenu(page, /Bird's eye/)
  await page.getByRole('button', { name: 'Close settings' }).click()
  const viewingLevel = () =>
    page.evaluate(() => window.__TEST__?.snapshot().viewingLevel ?? 0)
  const initialLevel = await viewingLevel()
  if (initialLevel < 1) await page.keyboard.press('PageUp')
  if (initialLevel > 1) await page.keyboard.press('PageDown')
  await expect.poll(viewingLevel).toBe(1)
  const grass = await findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 })
  await clickPieceAndExpectSelected(page, grass)
  const toolbox = page.getByTestId('selected-piece-toolbox')
  const read = () =>
    page.evaluate((uid) => {
      const piece = window.__TEST__
        ?.listPieces()
        .find((candidate) => candidate.uid === uid)
      return {
        altitude: piece?.altitude,
        viewingLevel: window.__TEST__?.snapshot().viewingLevel,
      }
    }, grass)
  await expect(toolbox).not.toContainText('Unsupported')
  await toolbox.getByRole('button', { name: 'Level Up' }).click()
  await expect.poll(read).toEqual({ altitude: 1, viewingLevel: 2 })
  await expect(toolbox).toContainText('Unsupported: Nothing under it')
  await toolbox.getByRole('button', { name: 'Level Down' }).click()
  await expect.poll(read).toEqual({ altitude: 0, viewingLevel: 1 })
  await expect(toolbox).not.toContainText('Unsupported')
})

test('the phone toolbox explains an unsupported drag target', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await pickFromMenu(page, /Bird's eye/)
  await page.getByRole('button', { name: 'Close settings' }).click()

  const viewingLevel = () =>
    page.evaluate(() => window.__TEST__?.snapshot().viewingLevel ?? 0)
  const initialLevel = await viewingLevel()
  if (initialLevel < 1) await page.keyboard.press('PageUp')
  if (initialLevel > 1) await page.keyboard.press('PageDown')
  await expect.poll(viewingLevel).toBe(1)
  const grass = await findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 })
  await clickPieceAndExpectSelected(page, grass)
  const toolbox = page.getByTestId('selected-piece-toolbox')
  await toolbox.getByRole('button', { name: 'Level Up' }).click()
  await expect(toolbox).toContainText('Unsupported: Nothing under it')

  await startDrag(page, grass, { q: 4, r: 3, altitude: 0 })
  await expect
    .poll(async () => page.evaluate(() => window.__TEST__?.snapshot().drag))
    .toMatchObject({
      state: 'dragging',
      unsupported: true,
      targetHex: { q: 4, r: 3, altitude: 0 },
    })
  await expect(toolbox).toContainText('Unsupported: Nothing under it')
  await page.mouse.up()
})
