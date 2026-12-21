import type { Page } from '@playwright/test'

export function buildDock(page: Page) {
  return page.getByRole('region', { name: 'Build dock', exact: true })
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
