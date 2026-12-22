import { expect, mapUrl, test, waitForAppReady } from './fixtures'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'

const INFINITE_MAP = {
  ...FIXTURE_HEX_MAP,
  id: 'e2e-infinite-grid',
  name: 'E2E Infinite Grid',
  shape: 'infinite' as const,
}

test('enables the visual infinite-grid preview without moving the camera', async ({
  page,
}) => {
  await page.goto(mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)

  const canvas = page.locator('canvas[data-engine]')
  await expect(canvas).not.toHaveAttribute('data-infinite-grid-visible')

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: '3D View' }).click()
  await waitForAppReady(page)
  const poseBefore = await page.evaluate(() => window.__TEST__?.cameraPose())
  const hexScreenPos = () =>
    page.evaluate(
      () =>
        window.__TEST__?.screenPosOfHex({ q: 0, r: 2, altitude: 0 }) ?? null,
    )
  // The settings panel slides in and moves the canvas; wait until it stops.
  let hexBefore = await hexScreenPos()
  await expect
    .poll(
      async () => {
        const previous = hexBefore
        hexBefore = await hexScreenPos()
        return JSON.stringify(previous) === JSON.stringify(hexBefore)
      },
      { intervals: [300] },
    )
    .toBe(true)
  const gridSwitch = page.getByRole('checkbox', {
    name: 'Show infinite grid',
  })
  await expect(gridSwitch).not.toBeChecked()
  await gridSwitch.click()
  await expect(canvas).toHaveAttribute('data-infinite-grid-visible', 'true')

  expect(await page.evaluate(() => window.__TEST__?.cameraPose())).toEqual(
    poseBefore,
  )
  expect(
    await page.evaluate(
      () =>
        window.__TEST__?.screenPosOfHex({ q: 0, r: 2, altitude: 0 }) ?? null,
    ),
  ).toEqual(hexBefore)
})

test('always displays the infinite grid even when its preview setting is off', async ({
  page,
}) => {
  await page.goto(mapUrl(INFINITE_MAP, []))
  await waitForAppReady(page)

  const canvas = page.locator('canvas[data-engine]')
  await expect(canvas).toHaveAttribute('data-infinite-grid-visible', 'true')

  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: '3D View' }).click()
  await expect(
    page.getByRole('checkbox', { name: 'Show infinite grid' }),
  ).not.toBeChecked()
})
