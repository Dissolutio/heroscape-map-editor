import { expect, FIXTURE_URL, test, waitForAppReady } from './fixtures'
import { openSettingsTab } from './settings'

test('SVG and PDF share persisted export padding without moving pieces', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const before = await page.evaluate(() => window.__TEST__?.listPieces())
  await page.getByRole('button', { name: 'View 2D Map' }).click()
  const panel = await openSettingsTab(page, '2D / SVG')
  const padding = panel.getByRole('combobox', { name: 'Padding (hexes)' })
  const svg = page.locator('[id="2d-svg-view"]')
  const widths: number[] = []
  for (const value of ['0', '1', '3']) {
    await padding.click()
    await page.getByRole('option', { name: value, exact: true }).click()
    const box = await svg.getAttribute('viewBox')
    if (!box) throw new Error('Missing SVG viewBox')
    widths.push(Number(box.split(' ')[2]))
  }
  expect(widths[0]).toBeLessThan(widths[1])
  expect(widths[1]).toBeLessThan(widths[2])
  await openSettingsTab(page, 'PDF Export')
  await expect(
    panel.getByRole('combobox', { name: 'Padding (hexes)' }),
  ).toContainText('3')
  await page.getByRole('button', { name: 'View 3D Map' }).click()
  await waitForAppReady(page)
  expect(await page.evaluate(() => window.__TEST__?.listPieces())).toEqual(
    before,
  )
  await page.reload()
  await waitForAppReady(page)
  await openSettingsTab(page, '2D / SVG')
  await expect(
    panel.getByRole('combobox', { name: 'Padding (hexes)' }),
  ).toContainText('3')
})
