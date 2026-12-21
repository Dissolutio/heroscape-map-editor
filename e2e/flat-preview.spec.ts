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
  await expect
    .poll(async () =>
      Number(await ready.getAttribute('data-preview-piece-count')),
    )
    .toBeGreaterThan(0)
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
  await page.getByRole('button', { name: 'Next rotation' }).click()
  await expect(page.getByTestId('flat-preview-rotation')).toHaveText('1')
  expect(errors).toEqual([])
})
