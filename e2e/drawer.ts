import { type Page } from '@playwright/test'

export async function openDrawer(page: Page) {
  const drawer = page.getByRole('navigation', { name: 'Map menu' })
  if (await drawer.isVisible()) return drawer
  await page.getByRole('button', { name: 'Map menu', exact: true }).click()
  await drawer.waitFor()
  return drawer
}
