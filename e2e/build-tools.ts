import type { Page } from '@playwright/test'

export function buildDock(page: Page) {
  return page.getByRole('region', { name: 'Build dock', exact: true })
}

export async function openBuildPicker(page: Page) {
  const dock = buildDock(page)
  const selector = dock.getByRole('combobox', { name: 'Pen Mode' })
  if (!(await selector.isVisible())) {
    const handle = dock.getByRole('button', { name: 'Build picker' })
    if ((await handle.getAttribute('aria-expanded')) !== 'true') {
      await handle.click()
    }
  }
  await selector.waitFor({ state: 'visible' })
  return dock
}

export async function openResizeShift(page: Page) {
  const panel = page.getByRole('region', {
    name: 'Resize / Shift',
    exact: true,
  })
  if (!(await panel.isVisible()))
    await page
      .getByRole('button', { name: 'Resize / Shift', exact: true })
      .click()
  await panel.waitFor()
  return panel
}
