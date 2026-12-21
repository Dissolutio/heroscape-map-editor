import type { Page } from '@playwright/test'
import { expect } from './fixtures'

export async function openDrawer(page: Page) {
  const drawer = page.getByRole('navigation', { name: 'Map menu' })
  // Clicking an item closes the drawer with a slide-out animation. A drawer
  // that is still sliding out is visible but about to detach, so wait for it
  // to finish before deciding whether to open it again.
  const closing = page.locator('[data-ending-style]', { has: drawer })
  if (await closing.count()) await drawer.waitFor({ state: 'hidden' })
  if (await drawer.isVisible()) return drawer
  await page.getByRole('button', { name: 'Map menu', exact: true }).click()
  await drawer.waitFor()
  await expect(
    page.locator('[data-starting-style]', { has: drawer }),
  ).toHaveCount(0)
  return drawer
}
