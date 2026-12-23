import { openSettingsTab } from './settings'
import { CAMERA_FOV } from '../src/utils/constants'
import {
  FIXTURE_URL,
  expect,
  saveEvidence,
  test,
  waitForAppReady,
  waitForStillCamera,
} from './fixtures'

test('3D look settings preview, persist, invalidate shadows, and reset', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'settings',
      JSON.stringify({
        v: 1,
        values: { isLightsAndShadowsRender: true, isOrthoCam: false },
      }),
    )
  })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')
  const graphics = page.getByTestId('graphics-tier-select')
  await graphics.click()
  await page.getByRole('option', { name: 'Medium (diffuse textures)' }).click()
  await expect(page.getByTestId('graphics-texture-status')).toHaveText(
    'Textures ready',
  )
  await page.getByRole('button', { name: '3D look...' }).click()

  const dialog = page.getByRole('dialog', { name: '3D look settings' })
  const fovSlider = dialog.getByRole('slider', { name: 'Field of view' })
  const slider = dialog.getByRole('slider', { name: 'Exposure' })
  const cameraDistance = () =>
    page.evaluate(() => {
      const pose = window.__TEST__?.cameraPose()
      if (!pose) return null
      return Math.hypot(
        pose.position[0] - pose.target[0],
        pose.position[1] - pose.target[1],
        pose.position[2] - pose.target[2],
      )
    })
  const shadowCount = async () =>
    Number(
      await page
        .locator('canvas[data-engine]')
        .getAttribute('data-shadow-render-count'),
    )
  await waitForStillCamera(page)
  const initialDistance = await cameraDistance()
  if (initialDistance === null) throw new Error('Expected perspective camera')

  await fovSlider.focus()
  await page.keyboard.press('End')
  await expect(fovSlider).toHaveAttribute('aria-valuenow', '90')
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().cameraFov))
    .toBe(90)
  await waitForStillCamera(page)
  const updatedDistance = await cameraDistance()
  if (updatedDistance === null) throw new Error('Expected perspective camera')
  expect(updatedDistance).toBeCloseTo(
    (initialDistance * Math.tan((CAMERA_FOV * Math.PI) / 360)) /
      Math.tan((90 * Math.PI) / 360),
    1,
  )
  await expect
    .poll(() =>
      page.evaluate(() => {
        const settings = JSON.parse(localStorage.getItem('settings') ?? '{}')
        return settings.values?.lookSettings?.fov
      }),
    )
    .toBe(90)
  await page.getByRole('button', { name: 'Close 3D look settings' }).click()
  await page.getByRole('button', { name: 'Take map picture' }).click()
  const transparentBackground = page.getByRole('checkbox', {
    name: 'Transparent background by default',
  })
  await transparentBackground.check()
  await expect
    .poll(() =>
      page.evaluate(() => {
        const settings = JSON.parse(localStorage.getItem('settings') ?? '{}')
        return settings.values?.lookSettings?.transparentPictureBackground
      }),
    )
    .toBe(true)
  await page.getByRole('button', { name: '3D look...' }).click()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.mouse.move(0, 0)
  await dialog.getByRole('button', { name: 'Copy settings as JSON' }).click()
  await expect
    .poll(() =>
      page.evaluate(async () =>
        JSON.parse(await navigator.clipboard.readText()),
      ),
    )
    .toMatchObject({ fov: 90, transparentPictureBackground: true })
  const before = await shadowCount()

  await slider.focus()
  await page.keyboard.press('End')
  await expect(slider).toHaveAttribute('aria-valuenow', '3')
  await expect
    .poll(() =>
      page.evaluate(() => {
        const settings = JSON.parse(localStorage.getItem('settings') ?? '{}')
        return settings.values?.lookSettings?.exposure
      }),
    )
    .toBe(3)
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  )

  const after = await shadowCount()
  expect(after).toBeGreaterThan(before)
  expect(after - before).toBeLessThanOrEqual(4)

  await page.getByRole('button', { name: 'Reset to defaults' }).click()
  await expect
    .poll(() =>
      page.evaluate(() => {
        const settings = JSON.parse(localStorage.getItem('settings') ?? '{}')
        return settings.values?.lookSettings
      }),
    )
    .toBeUndefined()
  await expect(slider).toHaveAttribute('aria-valuenow', '1')
  await expect(fovSlider).toHaveAttribute('aria-valuenow', '65')
  await expect(transparentBackground).not.toBeChecked()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().cameraFov))
    .toBe(65)
})

test('lighting presets update the scene and custom settings persist', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('settings')) return
    localStorage.setItem(
      'settings',
      JSON.stringify({
        v: 1,
        values: { isLightsAndShadowsRender: true, isOrthoCam: false },
      }),
    )
  })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')
  await page.getByTestId('graphics-tier-select').click()
  await page.getByRole('option', { name: 'High (PBR textures)' }).click()
  await expect(page.getByTestId('graphics-texture-status')).toHaveText(
    'Textures ready',
  )
  await page.getByRole('button', { name: '3D look...' }).click()

  const dialog = page.getByRole('dialog', { name: '3D look settings' })
  const presetPicker = dialog.getByRole('combobox', {
    name: 'Lighting preset',
  })
  const presets = [
    {
      label: 'Midday',
      direction: [0.4, 1, 0.3],
      color: '#fff4df',
      intensity: 3,
    },
    {
      label: 'Morning (east)',
      direction: [1, 0.65, 0],
      color: '#ffd2a1',
      intensity: 2.4,
    },
    {
      label: 'Evening (west)',
      direction: [-1, 0.55, 0],
      color: '#ffb078',
      intensity: 2.4,
    },
    {
      label: 'Overcast',
      direction: [-0.2, 1, 0.2],
      color: '#e6efff',
      intensity: 1.2,
    },
    {
      label: 'Studio',
      direction: [-0.6, 1, 0.4],
      color: '#fff8ed',
      intensity: 2,
    },
  ]

  for (const preset of presets) {
    await presetPicker.click()
    await page.getByRole('option', { name: preset.label }).click()
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().lighting))
      .toMatchObject({
        keyColor: preset.color,
        keyIntensity: preset.intensity,
      })
    const actualDirection = await page.evaluate(
      () => window.__TEST__?.snapshot().lighting?.keyDirection,
    )
    const length = Math.hypot(...preset.direction)
    for (const [index, coordinate] of preset.direction.entries()) {
      expect(actualDirection?.[index]).toBeCloseTo(coordinate / length, 3)
    }
    await page.getByRole('button', { name: 'Close 3D look settings' }).click()
    await saveEvidence(
      page,
      `lighting-${preset.label
        .toLowerCase()
        .replace(/[^a-z]+/g, '-')
        .replace(/^-|-$/g, '')}`,
    )
    await page.getByRole('button', { name: '3D look...' }).click()
  }

  await dialog.getByRole('slider', { name: 'Key light intensity' }).focus()
  await page.keyboard.press('End')
  await expect(presetPicker).toHaveText('Custom')
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().lighting))
    .toMatchObject({ keyIntensity: 5 })
  await expect
    .poll(() =>
      page.evaluate(() => {
        const settings = JSON.parse(localStorage.getItem('settings') ?? '{}')
        return settings.values?.lookSettings?.lightingPreset
      }),
    )
    .toBe('custom')

  await page.reload()
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')
  await page.getByTestId('graphics-tier-select').click()
  await page.getByRole('option', { name: 'High (PBR textures)' }).click()
  await expect(page.getByTestId('graphics-texture-status')).toHaveText(
    'Textures ready',
  )
  await page.getByRole('button', { name: '3D look...' }).click()
  const reloadedDialog = page.getByRole('dialog', {
    name: '3D look settings',
  })
  await expect(
    reloadedDialog.getByRole('combobox', { name: 'Lighting preset' }),
  ).toHaveText('Custom')
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().lighting))
    .toMatchObject({ keyIntensity: 5 })

  await reloadedDialog
    .getByRole('button', { name: 'Reset to defaults' })
    .click()
  await expect(
    reloadedDialog.getByRole('combobox', { name: 'Lighting preset' }),
  ).toHaveText('Midday')
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().lighting))
    .toMatchObject({
      keyColor: '#fff4df',
      keyIntensity: 3,
    })
})
