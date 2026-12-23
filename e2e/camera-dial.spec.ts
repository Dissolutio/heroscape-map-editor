import { expect, FIXTURE_URL, test, waitForAppReady } from './fixtures'

test('mobile camera dial opens by hold or keyboard and closes after use', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: 'http://localhost:5173',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  try {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await page.emulateMedia({ reducedMotion: 'reduce' })

    const camera = page.getByRole('group', { name: 'Camera controls' })
    await camera.getByRole('button', { name: 'Unlock camera' }).click()
    await expect(
      camera.getByRole('button', { name: 'Close camera actions' }),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    const trigger = camera.getByRole('button', { name: 'Zoom to map' })
    const bounds = await trigger.boundingBox()
    if (!bounds) throw new Error('Camera dial trigger is not visible')
    expect(bounds.width).toBe(bounds.height)
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await trigger.click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await trigger.focus()
    await page.keyboard.press('Enter')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await camera.getByRole('button', { name: 'Open camera actions' }).click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await page.keyboard.press('Escape')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')

    await trigger.dispatchEvent('pointerdown', {
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
    })
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await trigger.dispatchEvent('pointerup', {
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
    })

    await expect(
      camera.getByRole('button', { name: 'Lock camera' }),
    ).toBeVisible()
    await expect(
      camera.getByRole('button', { name: 'Reset camera' }),
    ).toBeVisible()
    await expect(
      camera.getByRole('button', {
        name: /Use (perspective|orthographic) camera/,
      }),
    ).toBeVisible()
    const transitionDuration = await page
      .locator('#camera-dial-actions')
      .evaluate((element) => getComputedStyle(element).transitionDuration)
    expect(transitionDuration).toBe('0s')

    await camera.getByRole('button', { name: 'Lock camera' }).click()
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')
    await expect(
      camera.getByRole('button', { name: 'Unlock camera' }),
    ).toBeVisible()

    await trigger.focus()
    await page.keyboard.press('ArrowDown')
    const unlock = camera
      .locator('#camera-dial-actions')
      .getByRole('button', { name: 'Unlock camera' })
    await expect(unlock).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(trigger).toHaveAttribute('aria-expanded', 'false')

    await trigger.focus()
    await page.keyboard.press('ArrowDown')
    await expect(trigger).toHaveAttribute('aria-expanded', 'true')
    await page.getByRole('button', { name: 'Map menu' }).click()
    await expect(
      page.locator('.camera-controls-mobile .camera-dial-trigger'),
    ).toHaveAttribute('aria-expanded', 'false')
    await page.keyboard.press('Escape')
  } finally {
    await context.close()
  }
})

test('camera lock defaults by device and remembers the phone choice', async ({
  browser,
}) => {
  const phone = await browser.newContext({
    baseURL: 'http://localhost:5173',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  const desktop = await browser.newContext({
    baseURL: 'http://localhost:5173',
    viewport: { width: 1280, height: 800 },
  })
  try {
    const phonePage = await phone.newPage()
    await phonePage.goto(FIXTURE_URL)
    await waitForAppReady(phonePage)
    const phoneCamera = phonePage.getByRole('group', {
      name: 'Camera controls',
    })
    const unlock = phoneCamera.getByRole('button', { name: 'Unlock camera' })
    await expect(unlock).toBeVisible()
    await unlock.click()
    await expect(
      phoneCamera.getByRole('button', { name: 'Close camera actions' }),
    ).toBeVisible()
    await phonePage.reload()
    await waitForAppReady(phonePage)
    await expect(
      phonePage
        .getByRole('group', { name: 'Camera controls' })
        .getByRole('button', { name: 'Open camera actions' }),
    ).toBeVisible()
    await phonePage
      .getByRole('group', { name: 'Camera controls' })
      .getByRole('button', { name: 'Open camera actions' })
      .click()
    await phonePage
      .getByRole('group', { name: 'Camera controls' })
      .getByRole('button', { name: 'Lock camera' })
      .click()
    await phonePage.reload()
    await waitForAppReady(phonePage)
    await expect(
      phonePage
        .getByRole('group', { name: 'Camera controls' })
        .getByRole('button', { name: 'Unlock camera' }),
    ).toBeVisible()

    const desktopPage = await desktop.newPage()
    await desktopPage.goto(FIXTURE_URL)
    await waitForAppReady(desktopPage)
    await expect(
      desktopPage
        .getByRole('group', { name: 'Camera controls' })
        .getByRole('button', { name: 'Lock camera' }),
    ).toBeVisible()
    await expect(
      desktopPage
        .getByRole('group', { name: 'Camera controls' })
        .getByRole('button', { name: 'Unlock camera' }),
    ).toHaveCount(0)
  } finally {
    await phone.close()
    await desktop.close()
  }
})
