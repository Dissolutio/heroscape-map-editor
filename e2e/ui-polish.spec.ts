import { openResizeShift } from './build-tools'
import { openSettingsTab, setEditorView } from './settings'
import { openDrawer } from './drawer'
import { expect, mapUrl, test, waitForAppReady } from './fixtures'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'

test('camera actions and tooltips follow the active view', async ({ page }) => {
  const genericColorsText =
    'Cap colors also drive SVG/PDF; 2D sub-level shades are derived automatically. Side colors affect only 3D.'
  const buriedMarksText =
    '* = the top of this tile will be covered. † = its sides will be covered. Both = fully hidden, so any piece of the same size and kind (solid for solid, fluid for fluid) works.'
  const cameraAction = page.getByRole('button', { name: /Zoom to map/ })

  await openSettingsTab(page, '3D View')
  await expect(cameraAction).toBeVisible()
  await expect(page.getByRole('button', { name: /Reset camera/ })).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Use (perspective|orthographic) camera/ }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: /Take map picture/ }),
  ).toBeVisible()

  await openSettingsTab(page, 'General')
  const genericColorsLabel = page.getByText('Generic piece colors', {
    exact: true,
  })
  await genericColorsLabel.hover()
  await expect(page.getByRole('tooltip')).toHaveText(genericColorsText)

  await page.mouse.move(0, 0)
  await setEditorView(page, '2d')
  await expect(cameraAction).toBeVisible()
  await expect(genericColorsLabel).toBeVisible()

  await page.mouse.move(0, 0)
  await page
    .getByRole('button', { name: 'View pdf build instructions' })
    .click()
  await expect(cameraAction).toHaveCount(0)
  await openSettingsTab(page, 'PDF Export')
  const buriedMarksSwitch = page.getByRole('checkbox', {
    name: /Show Buried-Tile Marks/,
  })
  await expect(buriedMarksSwitch).toBeVisible()
  await buriedMarksSwitch.hover()
  await expect(page.getByRole('tooltip')).toHaveText(buriedMarksText)
})

for (const width of [375, 1280]) {
  test(`top bar and drawer at ${width}px`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({ width, height: 812 })
    await waitForAppReady(page)
    const modes = page.getByRole('group', { name: 'Map view' })
    await expect(modes.getByRole('button', { pressed: true })).toHaveText('3D')
    await setEditorView(page, '2d')
    await expect(page.locator('canvas[data-engine]')).toBeVisible()
    await expect(
      modes.getByRole('button', { name: 'View 2D Map' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await modes
      .getByRole('button', { name: 'View pdf build instructions' })
      .click()
    await expect(
      page.getByRole('button', { name: /Download build instructions/ }),
    ).toBeVisible()
    await expect(page.getByTestId('pdf-page-canvas')).toHaveAttribute(
      'data-rendered',
      'true',
      { timeout: 120_000 },
    )
    await modes.getByRole('button', { name: 'View 3D Map' }).click()
    const drawer = await openDrawer(page)
    await expect(
      drawer.getByRole('button', { name: 'Create New Map' }),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(drawer).toBeHidden()
    await expect(page.getByRole('button', { name: 'Map menu' })).toBeFocused()
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await expect(
      page.getByRole('button', { name: 'Hotkeys', exact: true }),
    ).toBeVisible()
  })
}

test('fullscreen stays available on narrow screens when supported', async ({
  page,
}) => {
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 812 })
    await waitForAppReady(page)
    const header = page.locator('[data-slot="app-bar"]')
    const fullscreen = page.getByRole('button', { name: 'Enter fullscreen' })
    const viewGroup = page.getByRole('group', { name: 'Map view' })
    await expect(fullscreen).toBeVisible()
    await expect(viewGroup).toBeVisible()

    const fullscreenBounds = await fullscreen.boundingBox()
    const viewBounds = await viewGroup.boundingBox()
    const headerBounds = await header.boundingBox()
    const viewButtons = await viewGroup.getByRole('button').all()
    expect(fullscreenBounds?.width).toBeGreaterThanOrEqual(44)
    expect(fullscreenBounds?.height).toBeGreaterThanOrEqual(44)
    expect(viewBounds?.x).toBeGreaterThanOrEqual(0)
    expect(
      (viewBounds?.x ?? Infinity) + (viewBounds?.width ?? 0),
    ).toBeLessThanOrEqual(width)
    expect(viewBounds?.height).toBeLessThanOrEqual(40)
    expect(headerBounds?.height).toBeLessThanOrEqual(52)
    for (const button of viewButtons) {
      const bounds = await button.boundingBox()
      expect(bounds?.width).toBeGreaterThanOrEqual(44)
      expect(bounds?.height).toBeGreaterThanOrEqual(44)
    }
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  }
})

test.describe('touch phone views', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })

  test('starts in 2D and keeps touch controls available at phone widths', async ({
    page,
  }) => {
    for (const width of [390, 360]) {
      await page.setViewportSize({ width, height: 844 })
      await waitForAppReady(page)
      const header = page.locator('[data-slot="app-bar"]')
      const modes = page.getByRole('group', { name: 'Map view' })
      const camera = page.getByRole('group', { name: 'Camera controls' })
      await expect(
        modes.getByRole('button', { name: 'View 2D Map' }),
      ).toHaveAttribute('aria-pressed', 'true')
      await expect(page.locator('canvas[data-engine]')).toBeVisible()
      await expect(
        camera.getByRole('button', { name: 'Unlock camera' }),
      ).toBeVisible()
      await expect(
        camera.getByRole('button', { name: 'Unlock camera' }),
      ).toHaveCSS('color', 'rgb(220, 38, 38)')
      await expect(
        camera.locator('.camera-dial-actions').getByRole('button', {
          name: 'Zoom to map',
        }),
      ).toBeHidden()

      const headerBounds = await header.boundingBox()
      for (const button of await modes.getByRole('button').all()) {
        const bounds = await button.boundingBox()
        expect(bounds?.width).toBeGreaterThanOrEqual(44)
        expect(bounds?.height).toBeGreaterThanOrEqual(44)
      }
      expect(headerBounds?.height).toBeLessThanOrEqual(52)

      await page.emulateMedia({ colorScheme: 'dark' })
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      await page.emulateMedia({ colorScheme: 'light' })
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

      await camera.getByRole('button', { name: 'Open camera actions' }).click()
      await expect(
        camera.locator('.camera-dial-actions').getByRole('button', {
          name: 'Zoom to map',
        }),
      ).toBeVisible()
      await camera.getByRole('button', { name: 'Close camera actions' }).click()
      await camera.getByRole('button', { name: 'Unlock camera' }).click()
      await expect(
        camera.getByRole('button', { name: 'Lock camera' }),
      ).toBeVisible()
      await camera.getByRole('button', { name: 'Open camera actions' }).click()
      await expect(
        camera.locator('.camera-dial-actions').getByRole('button', {
          name: 'Zoom to map',
        }),
      ).toBeVisible()
      await camera.getByRole('button', { name: 'Close camera actions' }).click()
      await camera.getByRole('button', { name: 'Lock camera' }).click()

      await setEditorView(page, '3d')
      await expect(
        camera.getByRole('button', { name: 'Zoom to map' }),
      ).toBeVisible()
      await expect(
        camera.getByRole('button', { name: 'Unlock camera' }),
      ).toHaveCSS('color', 'rgb(220, 38, 38)')
      await camera.getByRole('button', { name: 'Open camera actions' }).click()
      await expect(
        camera.locator('.camera-dial-actions').getByRole('button', {
          name: 'Unlock camera',
        }),
      ).toBeVisible()
      await camera.getByRole('button', { name: 'Close camera actions' }).click()
      await camera.getByRole('button', { name: 'Unlock camera' }).click()
      await camera.getByRole('button', { name: 'Open camera actions' }).click()
      await expect(
        camera.locator('.camera-dial-actions').getByRole('button', {
          name: 'Lock camera',
        }),
      ).toBeVisible()
      await camera
        .locator('.camera-dial-actions')
        .getByRole('button', { name: 'Lock camera' })
        .click()
      await expect(
        camera.getByRole('button', { name: 'Unlock camera' }),
      ).toBeVisible()
      await expect(
        camera.getByRole('button', { name: 'Open camera actions' }),
      ).toBeVisible()
      await setEditorView(page, '2d')
    }
  })
})

test('fullscreen is hidden when the browser API is unavailable', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(Element.prototype, 'requestFullscreen', {
      configurable: true,
      value: undefined,
    })
  })
  await page.reload()
  await waitForAppReady(page)
  await expect(
    page.getByRole('button', { name: 'Enter fullscreen' }),
  ).toHaveCount(0)
})

test('direct view links still open their requested view', async ({ page }) => {
  test.setTimeout(180_000)
  const fixtureUrl = mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS)

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(`${fixtureUrl}&v=b`)
  await waitForAppReady(page)
  await expect(page.locator('canvas[data-engine]')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'View 2D Map' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'View 3D Map' })).toHaveCount(1)
  await expect(
    page.getByRole('button', { name: 'View pdf build instructions' }),
  ).toHaveCount(1)

  await page.goto(`${fixtureUrl}&v=a`)
  await expect(page.getByTestId('pdf-page-canvas')).toHaveAttribute(
    'data-rendered',
    'true',
    { timeout: 120_000 },
  )
  await expect(page.getByRole('button', { name: 'View 2D Map' })).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'View 3D Map' })).toHaveCount(1)
})

test('new map author appears in Edit Map Details and can be remembered', async ({
  page,
}) => {
  await openDrawer(page)
  await page.getByRole('button', { name: 'Create New Map' }).click()

  await page.getByRole('textbox', { name: 'Map Title' }).fill('Authored Map')
  await page.getByRole('textbox', { name: 'Map Author' }).fill('Map Builder')
  await page.getByRole('textbox', { name: 'Map Notes' }).fill('Map notes')

  const rememberName = page.getByRole('checkbox', {
    name: 'Remember my name for new maps',
  })
  await expect(rememberName).not.toBeChecked()
  await rememberName.check()
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await waitForAppReady(page)

  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Map Details' }).click()
  await expect(page.getByRole('textbox', { name: 'Map Author' })).toHaveValue(
    'Map Builder',
  )
  await expect(page.getByRole('textbox', { name: 'Map Notes' })).toHaveValue(
    'Map notes',
  )

  await page.getByRole('button', { name: 'Cancel' }).click()
  await openDrawer(page)
  await page.getByRole('button', { name: 'Create New Map' }).click()
  await expect(page.getByRole('textbox', { name: 'Map Author' })).toHaveValue(
    'Map Builder',
  )
  await expect(rememberName).toBeChecked()

  await rememberName.uncheck()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await openDrawer(page)
  await page.getByRole('button', { name: 'Create New Map' }).click()
  await expect(page.getByRole('textbox', { name: 'Map Author' })).toHaveValue(
    '',
  )
  await expect(rememberName).not.toBeChecked()
})

test('Pieces Grid filters survive zooming to a piece', async ({ page }) => {
  await openDrawer(page)
  await page.getByRole('button', { name: 'View Pieces Grid' }).click()

  const search = page.getByRole('searchbox')
  await search.fill('Sand')
  const sandRow = page.getByRole('row').filter({ hasText: '1-hex Sand' })
  await expect(sandRow).toHaveCount(1)
  await sandRow.getByRole('button', { name: 'Zoom To' }).click()
  await waitForAppReady(page)

  await openDrawer(page)
  await page.getByRole('button', { name: 'View Pieces Grid' }).click()
  await expect(page.getByRole('searchbox')).toHaveValue('Sand')
  await expect(
    page.getByRole('row').filter({ hasText: '1-hex Sand' }),
  ).toHaveCount(1)
})

test('Map Inventory selects available pen modes and disables unavailable ones', async ({
  page,
}) => {
  await page.goto(
    mapUrl({ ...FIXTURE_HEX_MAP, setsUsed: ['I'] }, FIXTURE_PIECE_IDS),
  )
  await waitForAppReady(page)
  await openDrawer(page)
  await page.getByRole('button', { name: 'View Map Inventory' }).click()

  const roadPen = page.getByRole('button', {
    name: 'Set 1-hex Road as pen mode',
  })
  await roadPen.click()
  await expect(page.getByTestId('app-status')).toContainText('pen rd1')
  await expect(
    page.getByRole('heading', { name: 'View Map Inventory' }),
  ).toBeVisible()

  const unavailableGrass = page.getByRole('button', {
    name: 'Set 1-hex Grass as pen mode',
  })
  await expect(unavailableGrass).toBeDisabled()
  await unavailableGrass.locator('xpath=..').hover()
  await expect(page.getByRole('tooltip')).toHaveText(
    'This piece is not available in the active terrain constraints.',
  )
})

test('map shrink controls are disabled when a piece occupies the removed edge', async ({
  page,
}) => {
  await page.goto(
    mapUrl({ ...FIXTURE_HEX_MAP, width: 3, length: 3 }, ['0~1~2~0~g1']),
  )
  await waitForAppReady(page)
  await openResizeShift(page)

  const removeLength = page.getByRole('button', {
    name: 'Remove the south row',
  })
  const removeWidth = page.getByRole('button', {
    name: 'Remove the east column',
  })
  await expect(removeLength).toBeDisabled()
  await expect(removeWidth).toBeDisabled()

  await removeLength.locator('xpath=..').hover()
  await expect(page.getByRole('tooltip')).toHaveText(
    'Cannot remove the south row because pieces occupy hexes in it',
  )
})
