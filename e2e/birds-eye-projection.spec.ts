import { expect, FIXTURE_URL, test, waitForAppReady } from './fixtures'
import { openSettingsTab } from './settings'

test('switches the rendered camera while it is locked', async ({ page }) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await page.evaluate(() => window.__TEST__?.setCamera([20, 28, 12], [2, 0, 3]))
  const free = await page.evaluate(() => window.__TEST__?.cameraQuaternion())
  const controls = page.getByRole('group', { name: 'Camera controls' }).first()
  await controls.getByRole('button', { name: 'Lock camera' }).click()
  const settings = await openSettingsTab(page, '3D View')
  const camera = settings.getByRole('combobox', { name: 'Camera mode' })
  await camera.click()
  await page.getByRole('option', { name: "Bird's eye (Models)" }).click()
  await expect
    .poll(async () => page.evaluate(() => window.__TEST__?.cameraQuaternion()))
    .not.toEqual(free)
  const bird = await page.evaluate(() => window.__TEST__?.cameraQuaternion())
  expect(Math.abs(bird?.[0] ?? 0)).toBeCloseTo(Math.SQRT1_2, 2)
  expect(Math.abs(bird?.[3] ?? 0)).toBeCloseTo(Math.SQRT1_2, 2)
  await camera.click()
  await page.getByRole('option', { name: 'Free camera' }).click()
  await expect
    .poll(async () => page.evaluate(() => window.__TEST__?.cameraQuaternion()))
    .toEqual(free)
})

test('Bird’s eye preserves a perspective Free pose and survives reload', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await page.keyboard.press('Insert')
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().isOrthoCam),
    )
    .toBe(false)
  await page.evaluate(() => window.__TEST__?.setCamera([20, 28, 12], [2, 0, 3]))
  const free = await page.evaluate(() => window.__TEST__?.cameraPose())
  const settings = await openSettingsTab(page, '3D View')
  const camera = settings.getByRole('combobox', { name: 'Camera mode' })
  await camera.click()
  await page.getByRole('option', { name: "Bird's eye (Models)" }).click()
  await expect
    .poll(async () => {
      const pose = await page.evaluate(() => window.__TEST__?.cameraPose())
      return pose ? Math.abs(pose.position[0] - pose.target[0]) : 1
    })
    .toBeLessThan(0.01)
  await camera.click()
  await page.getByRole('option', { name: 'Free camera' }).click()
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => window.__TEST__?.cameraPose()))?.position,
    )
    .toEqual(free?.position)
  await camera.click()
  await page.getByRole('option', { name: "Bird's eye (Models)" }).click()
  await page.reload()
  await waitForAppReady(page)
  const restored = await openSettingsTab(page, '3D View')
  await expect(
    restored.getByRole('combobox', { name: 'Camera mode' }),
  ).toContainText("Bird's eye (Models)")
  await restored.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: 'Free camera' }).click()
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().isOrthoCam),
    )
    .toBe(false)
  expect(free).not.toBeNull()
})
