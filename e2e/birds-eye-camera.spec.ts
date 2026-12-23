import {
  clickHex,
  expect,
  FIXTURE_URL,
  setPen,
  test,
  waitForAppReady,
  waitForStillCamera,
} from './fixtures'
import { openSettingsTab } from './settings'

test('Bird’s eye switches cameras, pans, zooms and preserves Free', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await waitForStillCamera(page)
  const free = await page.evaluate(() => window.__TEST__?.cameraPose())
  expect(await page.evaluate(() => window.__TEST__?.shadowMapEnabled())).toBe(
    true,
  )
  const settings = await openSettingsTab(page, '3D View')
  const camera = settings.getByRole('combobox', { name: 'Camera mode' })
  await camera.click()
  await page.getByRole('option', { name: "Bird's eye" }).click()
  await expect(
    settings.getByText(/places pieces on the viewing level/),
  ).toBeVisible()
  await expect
    .poll(async () => page.evaluate(() => window.__TEST__?.shadowMapEnabled()))
    .toBe(false)
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
  await waitForStillCamera(page)

  await expect
    .poll(async () => {
      const pose = await page.evaluate(() => window.__TEST__?.cameraPose())
      return pose ? Math.abs(pose.position[0] - pose.target[0]) : 1
    })

    .toBeLessThan(0.01)
  const before = await page.evaluate(() => window.__TEST__?.cameraPose())
  const point = await page.evaluate(
    () => window.__TEST__?.screenPosOfHex({ q: 1, r: 1, altitude: 0 }) ?? null,
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas || !point || !before || !free)
    throw new Error(
      `Camera unavailable: ${JSON.stringify({ canvas, point, before, free })}`,
    )
  await page.mouse.move(canvas.x + point.x, canvas.y + point.y)
  await page.mouse.down()
  await page.mouse.move(canvas.x + point.x + 80, canvas.y + point.y + 40, {
    steps: 8,
  })
  await page.mouse.up()
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => window.__TEST__?.cameraPose()))?.target,
    )
    .not.toEqual(before.target)
  const moved = await page.evaluate(() => window.__TEST__?.cameraPose())
  await page.mouse.wheel(0, -200)
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => window.__TEST__?.cameraPose()))?.zoom,
    )
    .not.toBe(moved?.zoom)
  await page.mouse.wheel(0, -100000)
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => window.__TEST__?.cameraPose()))?.zoom,
    )
    .toBe(200)
  await page.mouse.wheel(0, 100000)
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => window.__TEST__?.cameraPose()))?.zoom,
    )
    .toBe(0.1)
  await waitForAppReady(page)
  const controls = page.getByRole('group', { name: 'Camera controls' }).first()
  await controls.getByRole('button', { name: 'Lock camera' }).click()
  const locked = await page.evaluate(() => window.__TEST__?.cameraPose())
  await page.mouse.move(canvas.x + point.x, canvas.y + point.y)
  await page.mouse.down()
  await page.mouse.move(canvas.x + point.x + 50, canvas.y + point.y + 20)
  await page.mouse.up()
  expect(await page.evaluate(() => window.__TEST__?.cameraPose())).toEqual(
    locked,
  )
  await controls.getByRole('button', { name: 'Unlock camera' }).click()
  await controls.getByRole('button', { name: 'Zoom to map' }).click()
  await waitForAppReady(page)
  await waitForStillCamera(page)
  const fitted = await page.evaluate(() => window.__TEST__?.cameraPose())
  if (!fitted) throw new Error('Fitted camera unavailable')
  expect(Math.abs(fitted.position[0] - fitted.target[0])).toBeLessThan(0.01)
  expect(Math.abs(fitted.position[2] - fitted.target[2])).toBeLessThan(0.01)
  expect(
    await page.evaluate(() =>
      window.__TEST__?.screenPosOfHex({ q: -1, r: 3, altitude: 0 }),
    ),
  ).not.toBeNull()
  await page.setViewportSize({ width: 900, height: 700 })
  await waitForAppReady(page)
  await setPen(page, 'gn', 1)
  await clickHex(page, { q: 1, r: 1, altitude: 0 })
  await expect
    .poll(async () =>
      page.evaluate(() =>
        window.__TEST__
          ?.listPieces()
          .some((piece) => piece.inventoryID === 'gn1'),
      ),
    )
    .toBe(true)
  await openSettingsTab(page, '3D View')
  await camera.click()
  await page.getByRole('option', { name: 'Free camera' }).click()
  await expect
    .poll(async () => page.evaluate(() => window.__TEST__?.shadowMapEnabled()))
    .toBe(true)
  await waitForStillCamera(page)
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => window.__TEST__?.cameraPose()))?.position,
    )
    .toEqual(free.position)
})
