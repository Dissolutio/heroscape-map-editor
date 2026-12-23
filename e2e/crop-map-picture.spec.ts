import { openSettingsTab } from './settings'
import { openDrawer } from './drawer'
import { readFile } from 'node:fs/promises'
import { PNG } from 'pngjs'
import { expect, mapUrl, test, waitForAppReady } from './fixtures'
import { FIXTURE_HEX_MAP } from './fixture-map'

const storedPortrait = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const saved = localStorage.getItem('lastMapPortrait')
    if (!saved) return ''
    return (
      (JSON.parse(saved) as { mapPortraitBase64?: string }).mapPortraitBase64 ??
      ''
    )
  })

const waitForStoredPortraitToSettle = async (
  page: import('@playwright/test').Page,
) => {
  let previous = await storedPortrait(page)
  let stablePolls = 0
  await expect
    .poll(
      async () => {
        const current = await storedPortrait(page)
        stablePolls = current === previous ? stablePolls + 1 : 0
        previous = current
        return stablePolls
      },
      { intervals: [500] },
    )
    .toBeGreaterThanOrEqual(3)
  return previous
}

test('taking a map picture opens crop dialog; save and cancel behave correctly', async ({
  page,
}) => {
  await openSettingsTab(page, '3D View')
  await page.getByRole('button', { name: 'Take map picture' }).click()
  const takePicture = page.getByRole('button', {
    name: 'Take picture',
    exact: true,
  })
  const dialog = page.getByRole('dialog', { name: 'Crop map picture' })

  await takePicture.click()
  await expect(dialog).toBeVisible()
  await expect(
    dialog.getByRole('img', { name: 'Cropped result preview' }),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => storedPortrait(page)).toMatch(/^data:image\/jpeg/)
  const savedPortrait = await waitForStoredPortraitToSettle(page)

  await page.getByRole('button', { name: 'Use perspective camera' }).click()
  await waitForAppReady(page)
  await takePicture.click()
  await expect(dialog).toBeVisible()
  await expect.poll(() => storedPortrait(page)).not.toBe(savedPortrait)
  const portraitBeforeCancel = await waitForStoredPortraitToSettle(page)

  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(dialog).toBeHidden()
  expect(await waitForStoredPortraitToSettle(page)).toBe(portraitBeforeCancel)
})

test('one-shot transparent pictures preserve alpha without changing the default', async ({
  page,
}) => {
  const pictureGroup = page.getByRole('button', {
    name: 'Take map picture',
  })
  const takePicture = page.getByRole('button', {
    name: 'Take picture',
    exact: true,
  })
  const takeTransparentPicture = page.getByRole('button', {
    name: 'With transparent background',
    exact: true,
  })
  const cropDialog = page.getByRole('dialog', { name: 'Crop map picture' })
  const openPictureGroup = async () => {
    await openSettingsTab(page, '3D View')
    if (!(await takePicture.isVisible())) await pictureGroup.click()
  }

  const savePicture = async (action = takePicture) => {
    await openPictureGroup()
    await action.click()
    await expect(cropDialog).toBeVisible()
    await expect(
      cropDialog.getByRole('img', { name: 'Cropped result preview' }),
    ).toBeVisible()
    await cropDialog.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(cropDialog).toBeHidden()
  }
  const downloadPngAlphaAtCorner = async () => {
    await openDrawer(page)
    const downloadPicture = page.getByRole('button', {
      name: 'Download Map Picture',
    })
    const downloadPng = page.getByRole('button', {
      name: 'Download map picture as .PNG',
    })
    if (!(await downloadPng.isVisible())) await downloadPicture.click()
    const downloadPromise = page.waitForEvent('download')
    await downloadPng.click()
    const download = await downloadPromise
    const path = await download.path()
    if (!path) throw new Error('Expected downloaded map picture')
    const { data, width, height } = PNG.sync.read(await readFile(path))
    return [
      data[3],
      data[(width - 1) * 4 + 3],
      data[(height - 1) * width * 4 + 3],
      data[(height * width - 1) * 4 + 3],
    ]
  }

  await savePicture(takeTransparentPicture)
  expect(await downloadPngAlphaAtCorner()).toContain(0)
  await openPictureGroup()
  await expect(
    page.getByRole('checkbox', {
      name: 'Transparent background by default',
    }),
  ).not.toBeChecked()

  await savePicture()
  expect(await downloadPngAlphaAtCorner()).toEqual([255, 255, 255, 255])
})

test('transparent pictures omit the table when the map has no pieces', async ({
  page,
}) => {
  await page.goto(mapUrl(FIXTURE_HEX_MAP, []))
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')
  await page.getByRole('button', { name: 'Take map picture' }).click()
  await page
    .getByRole('button', {
      name: 'With transparent background',
      exact: true,
    })
    .click()

  const cropDialog = page.getByRole('dialog', { name: 'Crop map picture' })
  await expect(cropDialog).toBeVisible()
  await cropDialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(cropDialog).toBeHidden()

  await openDrawer(page)
  const downloadPng = page.getByRole('button', {
    name: 'Download map picture as .PNG',
  })
  if (!(await downloadPng.isVisible())) {
    await page.getByRole('button', { name: 'Download Map Picture' }).click()
  }
  const downloadPromise = page.waitForEvent('download')
  await downloadPng.click()
  const download = await downloadPromise
  const path = await download.path()
  if (!path) throw new Error('Expected downloaded map picture')
  const image = PNG.sync.read(await readFile(path))
  let opaquePixels = 0
  for (let offset = 3; offset < image.data.length; offset += 4) {
    if (image.data[offset] > 0) opaquePixels += 1
  }

  expect(opaquePixels).toBe(0)
})
