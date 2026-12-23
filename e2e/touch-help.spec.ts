import {
  expect,
  FIXTURE_URL,
  mapUrl,
  saveEvidence,
  saveLocatorEvidence,
  test,
  waitForAppReady,
} from './fixtures'
import { openBuildPicker, pickPieceByName } from './build-tools'
import { openDrawer } from './drawer'
import { openSettingsTab } from './settings'
import { openResizeShift } from './build-tools'
import { FIXTURE_HEX_MAP } from './fixture-map'

test.describe('touch help on phones', () => {
  test.use({
    viewport: { width: 360, height: 844 },
    hasTouch: true,
    isMobile: true,
  })

  test.beforeEach(async ({ page }) => {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
  })

  test('shows setting help without changing the setting and hides hotkeys', async ({
    page,
  }) => {
    const panel = await openSettingsTab(page, 'General')
    await expect(panel.getByRole('button', { name: 'Hotkeys' })).toBeHidden()
    await saveLocatorEvidence(panel, 'touch-help-settings-panel')

    await page.keyboard.press('F12')
    await expect(panel.getByRole('button', { name: 'Hotkeys' })).toBeVisible()

    const setting = panel.getByRole('checkbox', {
      name: 'Use Legacy Start Zones',
    })
    const checked = await setting.isChecked()
    const help = panel.getByRole('button', {
      name: 'Help: Use Legacy Start Zones',
    })
    await help.tap()

    const popup = page.getByRole('dialog', {
      name: 'Help: Use Legacy Start Zones',
    })
    await expect(popup).toContainText(
      'Enable/disable rendering start zones as circles and with classic colors',
    )
    await saveEvidence(page, 'touch-help-open-popup')
    const popupBounds = await popup.boundingBox()
    if (!popupBounds) throw new Error('Missing help popup bounds')
    expect(popupBounds.x).toBeGreaterThanOrEqual(0)
    expect(popupBounds.x + popupBounds.width).toBeLessThanOrEqual(360)
    await expect(setting).toBeChecked({ checked })

    const genericColorsHelp = panel.getByRole('button', {
      name: 'Help: Generic piece colors',
    })
    await genericColorsHelp.tap()
    const genericColorsPopup = page.getByRole('dialog', {
      name: 'Help: Generic piece colors',
    })
    await expect(popup).toBeHidden()
    await expect(genericColorsPopup).toBeVisible()
    await genericColorsHelp.tap()
    await expect(genericColorsPopup).toBeHidden()

    await help.tap()
    await panel.getByRole('tab', { name: '3D View' }).tap()
    await expect(popup).toBeHidden()
    await panel.getByRole('tab', { name: 'General' }).tap()

    await panel.getByRole('heading', { name: 'Settings' }).tap()
    await expect(popup).toBeHidden()

    await help.tap()
    await expect(popup).toBeVisible()
    await help.tap()
    await expect(popup).toBeHidden()

    await help.tap()
    await page.keyboard.press('Escape')
    await expect(popup).toBeHidden()
  })

  test('lines up setting help and leaves unlabeled rows aligned', async ({
    page,
  }) => {
    const panel = await openSettingsTab(page, '3D View')
    const startZonesHelp = panel.getByRole('button', {
      name: 'Help: Show Start Zones',
    })
    const glyphsHelp = panel.getByRole('button', {
      name: 'Help: Show Glyphs',
    })
    await expect(startZonesHelp).toBeVisible()
    await expect(glyphsHelp).toBeVisible()
    await expect(
      panel.getByRole('button', { name: 'Help: Show action log' }),
    ).toHaveCount(0)

    const startZonesHelpBounds = await startZonesHelp.boundingBox()
    const glyphsHelpBounds = await glyphsHelp.boundingBox()
    const startZonesBounds = await panel
      .getByRole('checkbox', { name: 'Show Start Zones' })
      .boundingBox()
    const actionLogBounds = await panel
      .getByRole('checkbox', { name: 'Show action log' })
      .boundingBox()
    if (
      !startZonesHelpBounds ||
      !glyphsHelpBounds ||
      !startZonesBounds ||
      !actionLogBounds
    ) {
      throw new Error('Missing setting row bounds')
    }

    expect(
      Math.abs(
        startZonesHelpBounds.x +
          startZonesHelpBounds.width -
          (glyphsHelpBounds.x + glyphsHelpBounds.width),
      ),
    ).toBeLessThanOrEqual(1)
    expect(startZonesBounds.x).toBe(actionLogBounds.x)
  })

  test('lines up 3D look, Bird\u2019s eye borders and VC help with the rest', async ({
    page,
  }) => {
    const panel = await openSettingsTab(page, 'General')
    const rightEdge = async (name: string) => {
      const help = panel.getByRole('button', { name: `Help: ${name}` })
      await help.scrollIntoViewIfNeeded()
      const bounds = await help.boundingBox()
      if (!bounds) throw new Error(`Missing help bounds: ${name}`)
      return bounds.x + bounds.width
    }
    const expected = await rightEdge('Use Legacy Start Zones')
    expect(await rightEdge('Include VC unit/terrain data')).toBeCloseTo(
      expected,
      0,
    )

    await openSettingsTab(page, '3D View')
    // Phones open in Bird's eye
    await panel.getByRole('combobox', { name: "Bird's eye look" }).click()
    await page.getByRole('option', { name: 'Flat tiles' }).click()
    await panel.getByRole('combobox', { name: 'Graphics' }).click()
    await page.getByRole('option', { name: /^Medium/ }).click()
    for (const name of [
      'Show Birds Eye Color Borders',
      'Graphics',
      '3D look',
    ]) {
      expect(await rightEdge(name)).toBeCloseTo(expected, 0)
    }
    await saveLocatorEvidence(panel, 'touch-help-3d-view')
  })

  test('explains the Infinite shape without moving the other choices', async ({
    page,
  }) => {
    await openDrawer(page)
    await page.getByRole('button', { name: 'Create New Map' }).click()
    const dialog = page.getByRole('dialog', { name: 'New Map' })
    const help = dialog.getByRole('button', { name: 'Help: Infinite' })
    await dialog.getByRole('radio', { name: 'Rectangle' }).tap()
    await help.tap()
    await expect(
      page.getByRole('dialog', { name: 'Help: Infinite' }),
    ).toContainText('The grid expands as needed while you build.')
    await expect(dialog.getByRole('radio', { name: 'Rectangle' })).toBeChecked()

    const lefts = await Promise.all(
      ['Infinite', 'Rectangle', 'Hexagon'].map(async (name) => {
        const bounds = await dialog.getByRole('radio', { name }).boundingBox()
        if (!bounds) throw new Error(`Missing radio bounds: ${name}`)
        return bounds.x
      }),
    )
    expect(Math.max(...lefts) - Math.min(...lefts)).toBeLessThanOrEqual(1)
    await saveEvidence(page, 'touch-help-new-map')
  })

  test('shows the current glyph description beside the picker', async ({
    page,
  }) => {
    const dock = await pickPieceByName(page, 'Glyph of Wannok')

    const help = dock.getByRole('button', {
      name: 'Help: Glyph of Wannok',
    })
    await expect(help).toBeVisible()
    await help.tap()
    const popup = page.getByRole('dialog', { name: 'Help: Glyph of Wannok' })
    await expect(popup).toContainText(
      'At the end of every round, roll the 20-sided die. If you roll a 1, the figure on the Glyph receives one wound.',
    )
    await saveEvidence(page, 'touch-help-glyph-picker')
  })

  test('uses touch language and omits keyboard-only objective guidance', async ({
    page,
  }) => {
    const dock = await openBuildPicker(page)
    await dock
      .getByRole('region', { name: 'Piece picker' })
      .getByRole('button', { name: 'Map marks', exact: true })
      .click()

    await expect(
      dock
        .getByRole('region', { name: 'Piece picker' })
        .getByRole('button', { name: 'Pick from map', exact: true }),
    ).toHaveAttribute('title', 'Tap a piece to make it the Active Piece')
    await expect(
      dock
        .getByRole('button', { name: 'Objective Marker', exact: true })
        .locator('[title]'),
    ).toHaveCount(0)
  })

  test('shows the trim reason when the empty map cannot be trimmed', async ({
    page,
  }) => {
    await page.goto(mapUrl(FIXTURE_HEX_MAP, []))
    await waitForAppReady(page)
    const panel = await openResizeShift(page)

    await expect(panel.getByRole('button', { name: 'Trim map' })).toBeDisabled()
    await expect(
      panel.getByText("There's nothing on the map to trim."),
    ).toBeVisible()
  })
})

test.describe('touch help on desktop', () => {
  test.use({
    viewport: { width: 1280, height: 820 },
    hasTouch: false,
    isMobile: false,
  })

  test('keeps help buttons hidden, hotkeys visible, and hover tooltips intact', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    const panel = await openSettingsTab(page, 'General')

    await expect(panel.getByRole('button', { name: 'Hotkeys' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Help:/ })).toHaveCount(0)
    await openSettingsTab(page, 'PDF Export')

    const buriedMarks = panel.getByRole('checkbox', {
      name: /Show Buried-Tile Marks/,
    })
    await buriedMarks.hover()
    await expect(page.getByRole('tooltip')).toContainText(
      '* = the top of this tile will be covered.',
    )
  })
})
