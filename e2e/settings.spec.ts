import { expect, test, waitForStillMap } from './fixtures'
import { openSettingsTab } from './settings'

for (const width of [390, 1280]) {
  test(`settings preview beside the map at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 })
    const panel = await openSettingsTab(page, 'General')
    await waitForStillMap(page)
    const canvas = page.locator('canvas[data-engine]').first()
    const mapBounds = await canvas.boundingBox()
    const settingsBounds = await panel.boundingBox()
    if (!mapBounds || !settingsBounds)
      throw new Error('Missing map or Settings')
    if (width < 600)
      expect(mapBounds.y + mapBounds.height).toBeLessThanOrEqual(
        settingsBounds.y + 1,
      )
    else
      expect(mapBounds.x + mapBounds.width).toBeLessThanOrEqual(
        settingsBounds.x + 1,
      )

    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

    const camera = page.getByRole('group', { name: 'Camera controls' })
    const openCameraActions = async () => {
      if (width < 600) {
        const zoom = camera.getByRole('button', { name: 'Zoom to map' })
        await zoom.focus()
        await page.keyboard.press('ArrowDown')
      }
    }
    await openCameraActions()
    await camera.getByRole('button', { name: 'Lock camera' }).click()
    await openCameraActions()
    // Phones show the lock twice: on the dial and in its open actions.
    await camera.getByRole('button', { name: 'Unlock camera' }).first().click()
    await panel.getByRole('combobox', { name: 'Theme' }).click()
    await page.getByRole('option', { name: 'Dark', exact: true }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await openSettingsTab(page, 'PDF Export')
    await panel
      .getByRole('checkbox', { name: 'Include piece key in SVG and PDF' })
      .check()
    await expect(camera).toBeVisible()
    await page.getByRole('button', { name: 'View 2D Map' }).click()
    await expect(camera).toBeHidden()
    await expect(
      panel.getByRole('tab', { name: 'PDF Export' }),
    ).toHaveAttribute('aria-selected', 'true')
    await panel.getByRole('button', { name: 'Close settings' }).click()
    await expect(
      page.getByRole('button', { name: 'Settings', exact: true }),
    ).toBeFocused()
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await openSettingsTab(page, 'PDF Export')
    await expect(
      panel.getByRole('checkbox', { name: 'Include piece key in SVG and PDF' }),
    ).toBeChecked()
    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
  })
}
