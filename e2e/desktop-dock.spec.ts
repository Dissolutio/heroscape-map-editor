import type { Page } from '@playwright/test'
import {
  buildPickerGroups,
  pickerFamilyNames,
} from '../src/data/buildPickerFamilies'
import { OBJECTIVE_MARKER_PEN_MODE } from '../src/data/objectiveMarkerConstants'
import { buildDock } from './build-tools'
import {
  expect,
  FIXTURE_URL,
  test,
  waitForAppReady,
  waitForStillMap,
} from './fixtures'

const family = (page: Page, name: string) =>
  buildDock(page)
    .getByRole('navigation', { name: 'Dock families' })
    .getByRole('button', { name, exact: true })

const markGroup = (page: Page, name: string) =>
  buildDock(page)
    .getByRole('group', { name: 'Map mark groups' })
    .getByRole('button', { name, exact: true })

async function open(page: Page) {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await waitForStillMap(page)
}

/** Text that doesn't fit its box, and boxes that would scroll sideways. */
const misfits = (page: Page) =>
  page.evaluate(() => {
    const text = [
      ...document.querySelectorAll(
        '.pull-dock .stock > span:not(.piece-picture),' +
          '.dock-family > span:not(.piece-picture),' +
          '.dock-marks button, .dock-terrain h3',
      ),
    ].filter(
      (e) =>
        e.scrollWidth > e.clientWidth + 1 ||
        e.scrollHeight > e.clientHeight + 1,
    )
    const panel = document.querySelector('.dock-panel')
    if (!panel) return ['no panel']
    const edge = panel.getBoundingClientRect()
    const outside = [...panel.querySelectorAll('[data-stock]')].filter((e) => {
      const box = e.getBoundingClientRect()
      return box.left < edge.left - 1 || box.right > edge.right + 1
    })
    const wide = [
      document.documentElement,
      ...document.querySelectorAll('.pull-dock, .pull-dock div'),
    ].filter(
      (e) =>
        e.scrollWidth > e.clientWidth + 1 &&
        getComputedStyle(e).overflowX !== 'visible',
    )
    return [...text, ...outside, ...wide].map(
      (e) => `${e.className}: ${e.textContent?.slice(0, 40)}`,
    )
  })

for (const width of [1280, 1024, 700]) {
  test(`every piece is in reach without scrolling sideways at ${width}px`, async ({
    page,
  }) => {
    test.setTimeout(120000)
    await page.setViewportSize({ width, height: 800 })
    // Tiles slide in, which would be measured as sticking out.
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await open(page)
    // The community pieces count too.
    await family(page, 'Ship and gear').click()
    await buildDock(page)
      .getByRole('checkbox', { name: 'Include VC unit/terrain data' })
      .click()

    const panel = page.locator('.dock-panel')
    const shown = new Set<string>()
    for (const name of pickerFamilyNames) {
      await family(page, name).click()
      await expect(family(page, name)).toHaveAttribute('aria-pressed', 'true')
      const headings =
        name === 'Map marks'
          ? buildPickerGroups
              .filter((group) => group.family === name)
              .map((group) => group.heading ?? '')
          : ['']
      for (const heading of headings) {
        if (heading) await markGroup(page, heading).click()
        for (const id of await panel
          .locator('[data-stock]')
          .evaluateAll((tiles) =>
            tiles.map((tile) => tile.getAttribute('data-stock') ?? ''),
          ))
          shown.add(id)
        expect(await misfits(page), `${name} ${heading}`).toEqual([])
      }
    }
    expect([...shown].sort()).toEqual(
      [...new Set(buildPickerGroups.flatMap((group) => group.ids))].sort(),
    )
  })
}

test('the dock takes a third at most, and the map stays still', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page)
  const canvas = page.locator('canvas[data-engine]')
  const map = await canvas.boundingBox()
  for (const name of pickerFamilyNames) {
    await family(page, name).click()
    const box = await buildDock(page).boundingBox()
    expect(box?.height).toBeLessThanOrEqual(800 / 3)
    expect(await canvas.boundingBox()).toEqual(map)
  }
})

test('folding leaves a slim row, and the choice and family are kept', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await open(page)
  const dock = buildDock(page)
  const canvas = page.locator('canvas[data-engine]')
  const height = async () => (await canvas.boundingBox())?.height ?? 0
  const before = await height()
  await family(page, 'Rocks').click()
  await dock.getByRole('button', { name: 'Fold dock' }).click()
  await expect(page.locator('.dock-panel')).toHaveCount(0)
  await expect.poll(height).toBeGreaterThan(before + 150)
  expect((await dock.boundingBox())?.height).toBeLessThanOrEqual(80)
  await expect(family(page, 'Rocks')).toBeVisible()
  await expect(dock.getByRole('button', { name: /^Active/ })).toBeVisible()
  for (const name of [/^Undo/, /^Redo/, 'Paint', 'Pick from map'])
    await expect(dock.getByRole('button', { name })).toBeVisible()

  await page.reload()
  await waitForAppReady(page)
  await expect(dock.getByRole('button', { name: 'Unfold dock' })).toBeVisible()
  // One click on a family opens the dock at it.
  await family(page, 'Ruins').click()
  await expect(family(page, 'Ruins')).toHaveAttribute('aria-pressed', 'true')
  await expect(
    dock.getByRole('button', { name: 'Ruins (2)', exact: true }),
  ).toBeVisible()
  await page.reload()
  await waitForAppReady(page)
  await expect(family(page, 'Ruins')).toHaveAttribute('aria-pressed', 'true')
})

test('the keyboard reaches families and pieces', async ({ page }) => {
  await open(page)
  const dock = buildDock(page)
  await family(page, 'Rocks').focus()
  await page.keyboard.press('Enter')
  const tile = (name: string) =>
    dock.locator('.dock-panel').getByRole('button', { name, exact: true })
  // One Tab stop for all the pieces.
  await expect(dock.locator('.dock-panel [tabindex="0"]')).toHaveCount(1)
  await tile('Rock Outcrop (1)').focus()
  await page.keyboard.press('ArrowRight')
  await expect(tile('Rock Outcrop (3)')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(
    dock.getByRole('button', { name: 'Active Piece Rock Outcrop (3)' }),
  ).toBeVisible()
  await expect(
    dock.getByRole('button', { name: 'Paint', exact: true }),
  ).toHaveAttribute('aria-pressed', 'false')
  await page.keyboard.press('ArrowLeft')
  await expect(tile('Rock Outcrop (1)')).toBeFocused()
})

test('a marker picked in the dock opens its settings there', async ({
  page,
}) => {
  await open(page)
  const dock = buildDock(page)
  await family(page, 'Map marks').click()
  await markGroup(page, 'Objective markers').click()
  await dock.locator(`[data-stock="${OBJECTIVE_MARKER_PEN_MODE}"]`).click()
  await expect(
    dock.getByRole('combobox', { name: 'Objective marker name' }),
  ).toBeVisible()
  await expect(
    dock.getByRole('button', { name: 'Paint', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('search has no second set of family buttons', async ({ page }) => {
  await open(page)
  const dock = buildDock(page)
  await dock.getByRole('button', { name: 'Build picker' }).click()
  const picker = dock.getByRole('region', { name: 'Piece picker' })
  await expect(picker.getByRole('region', { name: 'Rocks' })).toBeVisible()
  for (const name of pickerFamilyNames)
    await expect(dock.getByRole('button', { name, exact: true })).toHaveCount(1)
})
