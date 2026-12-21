import { buildDock, openBuildPicker } from './build-tools'
import { expect, FIXTURE_URL, test, waitForAppReady } from './fixtures'
import { openSettingsTab } from './settings'

test('mobile picker retains its selection through collapse and Settings', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)

  const dock = buildDock(page)
  const handle = dock.getByRole('button', { name: 'Build picker' })
  await expect(handle).toHaveAttribute('aria-expanded', 'false')
  await openBuildPicker(page)
  await openBuildPicker(page)
  await expect(handle).toHaveAttribute('aria-expanded', 'true')

  await dock.getByRole('combobox', { name: 'Pen Mode' }).click()
  await page.getByRole('option', { name: /^Sand \[/ }).click()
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
