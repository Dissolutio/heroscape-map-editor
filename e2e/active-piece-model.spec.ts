import type { Page } from '@playwright/test'
import { buildDock, closeBuildPicker, openBuildPicker } from './build-tools'
import {
  expect,
  FIXTURE_URL,
  saveEvidence,
  test,
  waitForAppReady,
  waitForStillMap,
} from './fixtures'
import { openSettingsTab } from './settings'

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

const model = (page: Page) =>
  page.locator('.active-stock canvas.active-piece-model')

/** The drawing as a string, and how many of its pixels are painted. */
const drawing = (page: Page) =>
  model(page).evaluate((canvas: HTMLCanvasElement) => {
    const { data } = canvas
      .getContext('2d')!
      .getImageData(0, 0, canvas.width, canvas.height)
    let painted = 0
    for (let i = 3; i < data.length; i += 4) if (data[i] > 200) painted++
    return { painted, url: canvas.toDataURL() }
  })

async function activate(page: Page, name: string) {
  const dock = await openBuildPicker(page)
  const picker = dock.getByRole('region', { name: 'Piece picker' })
  await picker.getByRole('textbox', { name: 'Search pieces' }).fill(name)
  await picker.getByRole('button', { name, exact: true }).click()
}

async function open(page: Page) {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await waitForStillMap(page)
}

test('the Active Piece is a model that turns, for land and for pieces', async ({
  page,
}) => {
  await open(page)
  for (const [name, id] of [
    // Grass is the Active Piece of a fresh visit.
    ['', 'g1'],
    ['Evergreen Tree (10)', 'tr10'],
  ]) {
    if (name) await activate(page, name)
    await expect(model(page)).toHaveAttribute('data-piece', id)
    await expect(model(page)).toHaveAttribute('data-spinning', 'true')
    const first = await drawing(page)
    expect(first.painted).toBeGreaterThan(500)
    await expect.poll(async () => (await drawing(page)).url).not.toBe(first.url)
    // The tile keeps its size.
    const box = await buildDock(page)
      .locator('.active-stock .stock')
      .boundingBox()
    expect([box?.width, box?.height]).toEqual([128, 96])
  }

  // It stands still while something covers the dock, and while the system
  // asks for reduced motion.
  const settings = await openSettingsTab(page, 'General')
  await expect(model(page)).toHaveAttribute('data-spinning', 'false')
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await expect(model(page)).toHaveAttribute('data-spinning', 'true')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(model(page)).toHaveAttribute('data-spinning', 'false')
  const still = await drawing(page)
  expect(still.painted).toBeGreaterThan(500)
  await page.waitForTimeout(500)
  expect((await drawing(page)).url).toBe(still.url)
})

test('the icon stays where the model cannot be loaded', async ({ page }) => {
  await page.route('**/piece-minis/tr11.bin', (route) =>
    route.fulfill({ status: 404 }),
  )
  await open(page)
  const failed = page.waitForResponse('**/piece-minis/tr11.bin')
  await activate(page, 'Evergreen Tree (11)')
  await failed
  const active = buildDock(page).locator('.active-stock')
  await expect(active.locator('.piece-picture')).toBeVisible()
  await expect(model(page)).toHaveCount(0)
})

test('the model on the dock in both themes', async ({ page }) => {
  await open(page)
  await activate(page, 'Evergreen Tree (10)')
  await closeBuildPicker(page)
  await expect(model(page)).toBeVisible()
  for (const theme of ['Light', 'Dark']) {
    const settings = await openSettingsTab(page, 'General')
    await settings.getByRole('combobox', { name: 'Theme' }).click()
    await page.getByRole('option', { name: theme, exact: true }).click()
    await settings.getByRole('button', { name: 'Close settings' }).click()
    await expect(model(page)).toBeVisible()
    await page.waitForTimeout(1500)
    await saveEvidence(page, `mini-phone-${theme.toLowerCase()}`)
  }
})
