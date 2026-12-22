import { openSettingsTab } from './settings'
import { expect, mapUrl, test, waitForAppReady } from './fixtures'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'

const viewports = [
  { width: 1280, height: 900, name: 'desktop' },
  { width: 390, height: 844, name: 'phone portrait' },
  { width: 844, height: 390, name: 'phone landscape' },
]

for (const viewport of viewports) {
  test(`PDF viewer pages and downloads at ${viewport.name}`, async ({
    page,
  }) => {
    test.setTimeout(180_000)
    await page.setViewportSize(viewport)
    await page.goto(
      mapUrl(
        { ...FIXTURE_HEX_MAP, name: 'Map Name', author: 'Map Builder' },
        FIXTURE_PIECE_IDS,
      ),
    )
    await waitForAppReady(page)
    await page
      .getByRole('button', { name: 'View pdf build instructions' })
      .click()

    const canvas = page.getByTestId('pdf-page-canvas')
    const pageCount = page.getByTestId('pdf-page-count')
    const viewer = page.getByRole('region', { name: 'PDF page viewer' })
    const previous = page.getByRole('button', { name: 'Previous page' })
    const next = page.getByRole('button', { name: 'Next page' })
    await expect(canvas).toBeVisible()
    await expect(canvas).toHaveAttribute('data-rendered', 'true', {
      timeout: 120_000,
    })
    await expect(pageCount).toHaveText(/Page 1 of \d+/, { timeout: 120_000 })
    await expect(previous).toBeDisabled()
    await expect(next).toBeEnabled()
    await expect(
      page.getByRole('button', {
        name: 'Download build instructions .pdf for: Map Name by Map Builder',
      }),
    ).toBeEnabled()

    const isNonBlank = await canvas.evaluate((element) => {
      const pageCanvas = element as HTMLCanvasElement
      const sample = document.createElement('canvas')
      sample.width = 100
      sample.height = 100
      const context = sample.getContext('2d')
      if (!context) return false
      context.drawImage(pageCanvas, 0, 0, sample.width, sample.height)
      const pixels = context.getImageData(
        0,
        0,
        sample.width,
        sample.height,
      ).data
      for (let index = 0; index < pixels.length; index += 4) {
        if (
          pixels[index] < 245 ||
          pixels[index + 1] < 245 ||
          pixels[index + 2] < 245
        )
          return true
      }
      return false
    })
    expect(isNonBlank).toBe(true)

    const pageTotal = Number((await pageCount.innerText()).split(' of ')[1])
    for (let currentPage = 2; currentPage <= pageTotal; currentPage += 1) {
      await next.click()
      await expect(pageCount).toHaveText(`Page ${currentPage} of ${pageTotal}`)
    }
    await expect(next).toBeDisabled()
    for (let currentPage = pageTotal - 1; currentPage >= 1; currentPage -= 1) {
      await previous.click()
      await expect(pageCount).toHaveText(`Page ${currentPage} of ${pageTotal}`)
    }
    await expect(previous).toBeDisabled()

    await viewer.focus()
    await page.keyboard.press('ArrowRight')
    await expect(pageCount).toHaveText(`Page 2 of ${pageTotal}`)
    await page.keyboard.press('ArrowLeft')
    await expect(pageCount).toHaveText(`Page 1 of ${pageTotal}`)

    if (viewport.width > 800)
      await expect(
        page.getByRole('button', { name: 'Open in new tab' }),
      ).toBeVisible()
    else
      await expect(
        page.getByRole('button', { name: 'Open in new tab' }),
      ).toHaveCount(0)

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page
        .getByRole('button', {
          name: 'Download build instructions .pdf for: Map Name by Map Builder',
        })
        .click(),
    ])
    expect(download.suggestedFilename()).toBe('Map_Name_by_Map_Builder.pdf')
  })
}

test('PDF setting updates the page without resetting its number', async ({
  page,
}) => {
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)
  await page
    .getByRole('button', { name: 'View pdf build instructions' })
    .click()

  const viewer = page.getByRole('region', { name: 'PDF page viewer' })
  const canvas = page.getByTestId('pdf-page-canvas')
  const pageCount = page.getByTestId('pdf-page-count')
  await expect(canvas).toHaveAttribute('data-rendered', 'true', {
    timeout: 120_000,
  })
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(pageCount).toHaveText(/Page 2 of \d+/)
  const originalUrl = await viewer.getAttribute('data-pdf-url')

  await openSettingsTab(page, 'PDF Export')
  const colorBorders = page.getByRole('checkbox', {
    name: 'PDF Color Borders',
  })
  if (await colorBorders.isChecked()) await colorBorders.uncheck()
  else await colorBorders.check()

  await expect
    .poll(() => viewer.getAttribute('data-pdf-url'), { timeout: 120_000 })
    .not.toBe(originalUrl)
  const updatedUrl = await viewer.getAttribute('data-pdf-url')
  await expect(pageCount).toHaveText(/Page 2 of \d+/)
  await expect
    .poll(() => canvas.getAttribute('data-rendered-url'), { timeout: 120_000 })
    .toBe(updatedUrl)
})
