import type { Page } from '@playwright/test'

export async function openSettingsTab(
  page: Page,
  name: 'General' | '3D View' | '2D / SVG' | 'PDF Export',
) {
  const panel = page.getByRole('region', { name: 'Settings', exact: true })
  if (!(await panel.isVisible()))
    await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await panel.getByRole('tab', { name, exact: true }).click()
  return panel
}
