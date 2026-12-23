import type { Page } from '@playwright/test'
import { openDrawer } from './drawer'

export function buildDock(page: Page) {
  return page.getByRole('region', { name: 'Build dock', exact: true })
}

export async function openBuildPicker(page: Page) {
  const dock = buildDock(page)
  const handle = dock.getByRole('button', { name: 'Build picker' })
  if ((await handle.getAttribute('aria-expanded')) !== 'true')
    await handle.click()
  await dock.getByRole('region', { name: 'Piece picker' }).waitFor()
  return dock
}

/** On desktop the open picker covers part of the map; close it to click there. */
export async function closeBuildPicker(page: Page) {
  const handle = buildDock(page).getByRole('button', { name: 'Build picker' })
  if ((await handle.getAttribute('aria-expanded')) === 'true')
    await handle.click()
  await buildDock(page)
    .getByRole('region', { name: 'Piece picker' })
    .waitFor({ state: 'hidden' })
}

export async function pickPieceByName(page: Page, name: string) {
  const stock = buildDock(page)
    .locator('.stock-row')
    .getByRole('button', { name, exact: true })
  if (
    (await stock.count()) === 1 &&
    (await stock.isEnabled()) &&
    (await stock.getAttribute('data-stock'))
  ) {
    if (
      (await stock.getAttribute('aria-pressed')) !== 'true' ||
      !(await page.getByText('Stop painting', { exact: true }).isVisible())
    )
      await stock.dblclick()
    return buildDock(page)
  }
  const dock = await openBuildPicker(page)
  const picker = dock.getByRole('region', { name: 'Piece picker' })
  await picker.getByRole('textbox', { name: 'Search pieces' }).fill(name)
  await picker.getByRole('button', { name, exact: true }).click()
  if (name !== 'Objective Marker')
    await dock.getByRole('button', { name: /^Active Piece / }).dblclick()
  return dock
}

export async function openResizeShift(page: Page) {
  const panel = page.getByRole('region', {
    name: 'Resize / Shift',
    exact: true,
  })
  const drawer = await openDrawer(page)
  if (!(await panel.isVisible()))
    await drawer
      .getByRole('button', { name: 'Resize / Shift', exact: true })
      .click()
  await panel.waitFor()
  return panel
}
