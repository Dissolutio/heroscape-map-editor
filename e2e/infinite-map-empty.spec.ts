import type { Page } from '@playwright/test'
import { openDrawer } from './drawer'
import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  expect,
  mapUrl,
  setPen,
  test,
  waitForAppReady,
  waitForStillCamera,
} from './fixtures'
import { openSettingsTab } from './settings'

const EMPTY_INFINITE_URL = mapUrl(
  { ...FIXTURE_HEX_MAP, id: 'e2e-infinite-empty', shape: 'infinite' },
  [],
)
const snapshot = (page: Page) =>
  page.evaluate(() => window.__TEST__?.snapshot())
const cameraPose = (page: Page) =>
  page.evaluate(() => window.__TEST__?.cameraPose())

/** Page coordinates of a table hex; fails when it isn't on the canvas. */
const pagePoint = async (page: Page, hex: { q: number; r: number }) => {
  const point = await page.evaluate(
    (target) =>
      window.__TEST__?.screenPosOfHex({ ...target, altitude: 0 }) ?? null,
    hex,
  )
  const bounds = await page.locator('canvas').first().boundingBox()
  if (!point || !bounds) throw new Error(`Hex ${hex.q},${hex.r} is off screen`)
  return { x: bounds.x + point.x, y: bounds.y + point.y }
}
const hover = async (page: Page, hex: { q: number; r: number }) => {
  const { x, y } = await pagePoint(page, hex)
  await page.mouse.move(x, y, { steps: 4 })
}
/** The camera points at a place, and the start of the grid is in view. */
const expectUsableCamera = async (page: Page) => {
  const pose = await cameraPose(page)
  const numbers = [...(pose?.position ?? []), ...(pose?.target ?? [])]
  expect(numbers).toHaveLength(6)
  expect(numbers.every((n) => Number.isFinite(n))).toBe(true)
  await pagePoint(page, { q: 0, r: 0 })
}
const chooseCamera = async (page: Page, name: string) => {
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
}

for (const mode of ['Free', "Bird's eye"]) {
  test(`${mode}: an empty infinite map keeps its view while zooming to map and hovering with a pen`, async ({
    page,
  }) => {
    await page.goto('/hs?e2e=1')
    await waitForAppReady(page)
    if (mode !== 'Free') await chooseCamera(page, mode)

    // From another map, so its view must not stay behind
    await openDrawer(page)
    await page.getByRole('button', { name: 'Create New Map' }).click()
    await page
      .getByRole('dialog', { name: 'New Map' })
      .getByRole('button', { name: 'Create' })
      .click()
    await waitForAppReady(page)
    await waitForStillCamera(page)
    await expect
      .poll(async () => (await cameraPose(page))?.target.map(Math.round))
      .toEqual([0, 0, 0])
    await expectUsableCamera(page)

    await page
      .getByRole('button', { name: /^Zoom to map/ })
      .first()
      .click()
    await waitForAppReady(page)
    await waitForStillCamera(page)
    await expectUsableCamera(page)

    const before = await cameraPose(page)
    await setPen(page, 'g', 3)
    await hover(page, { q: 1, r: 1 })
    await expect
      .poll(async () => (await snapshot(page))?.placementPreview?.status)
      .toBe('ok')
    // The first preview used to be framed as if a map had just loaded
    await waitForStillCamera(page)
    expect(await cameraPose(page)).toEqual(before)
  })
}

test('the pointer lights each empty hex it passes on an infinite map', async ({
  page,
}) => {
  await page.goto(EMPTY_INFINITE_URL)
  await waitForAppReady(page)
  await setPen(page, 'select', 0)

  for (const hex of [
    { q: 0, r: 0 },
    { q: 2, r: -1 },
    { q: -2, r: 2 },
  ]) {
    await hover(page, hex)
    await expect
      .poll(async () => (await snapshot(page))?.tableHighlight)
      .toEqual(hex)
  }
  await page.mouse.move(5, 5)
  await expect
    .poll(async () => (await snapshot(page))?.tableHighlight)
    .toBeNull()
})

test('the pen preview follows the pointer over an infinite map', async ({
  page,
}) => {
  await page.goto(EMPTY_INFINITE_URL)
  await waitForAppReady(page)
  await setPen(page, 'g', 1)

  for (const hex of [
    { q: 0, r: 0 },
    { q: 2, r: -1 },
    { q: -2, r: 2 },
  ]) {
    await hover(page, hex)
    await expect
      .poll(async () => (await snapshot(page))?.hoveredHex)
      .toEqual(hex)
  }
})
