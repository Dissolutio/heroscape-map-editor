import { expect, test } from './fixtures'

test('flat preview renders catalogue pieces without console errors', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto('/flat-preview')
  const ready = page.getByTestId('flat-preview-ready')
  await expect(ready).toBeAttached()
  const initialPieceCount = Number(
    await ready.getAttribute('data-preview-piece-count'),
  )
  expect(initialPieceCount).toBeGreaterThan(0)
  await expect(page.locator('canvas')).toBeVisible()
  await page.waitForFunction(
    () =>
      Number(document.querySelector('canvas')?.dataset.previewRenderedMeshes) >
      0,
  )
  await page.waitForFunction(
    () =>
      Number(document.querySelector('canvas')?.dataset.previewPathMeshes) > 0,
  )

  await expect(page.getByTestId('flat-preview-rotation')).toHaveText('0')
  const nameFilter = page.getByRole('textbox', { name: 'Filter by name' })
  await nameFilter.fill('snow')
  await expect
    .poll(async () =>
      Number(await ready.getAttribute('data-preview-piece-count')),
    )
    .toBeGreaterThan(0)
  await expect
    .poll(async () =>
      Number(await ready.getAttribute('data-preview-piece-count')),
    )
    .toBeLessThan(initialPieceCount)
  await nameFilter.fill('')
  await page
    .getByRole('combobox', { name: 'Filter by terrain' })
    .selectOption('ice')
  await expect
    .poll(async () =>
      Number(await ready.getAttribute('data-preview-piece-count')),
    )
    .toBe(4)
  // Every matching piece is on screen, below the toolbar.
  const viewport = page.viewportSize()
  if (!viewport) throw new Error('The page has no viewport size')
  for (const id of ['i1', 'i3', 'i4', 'i6']) {
    const label = page.locator('strong').getByText(id, { exact: true })
    await expect
      .poll(async () => {
        const box = await label.boundingBox()
        return (
          !!box &&
          box.x >= 0 &&
          box.y >= 0 &&
          box.x + box.width <= viewport.width &&
          box.y + box.height <= viewport.height
        )
      })
      .toBe(true)
  }
  await page.getByRole('button', { name: 'Next rotation' }).click()
  await expect(page.getByTestId('flat-preview-rotation')).toHaveText('1')
  expect(errors).toEqual([])
})
