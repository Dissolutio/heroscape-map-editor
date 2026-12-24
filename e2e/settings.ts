import type { Page } from '@playwright/test'
import { expect } from '@playwright/test'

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

export async function setEditorView(page: Page, mode: '2d' | '3d') {
  const name = mode === '2d' ? 'View 2D Map' : 'View 3D Map'
  const button = page.getByRole('button', { name })
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
}

export async function openLegacySvgPreview(page: Page) {
  await page.evaluate(async () => {
    const importModule = (path: string) => import(path)
    const { default: store } = await importModule('/src/store/store.ts')
    store.getState().toggleIs2DOpen(true)
  })
  await expect(page.locator('[id="2d-svg-view"]')).toBeVisible()
}
