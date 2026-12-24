import { expect, test } from './fixtures'

test('a failed WebGL startup offers diagnostics and keeps 2D available', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      configurable: true,
      value: new Proxy(getContext, {
        apply(target, thisArg, args: unknown[]) {
          if (String(args[0]).startsWith('webgl')) {
            throw new Error('forced WebGL context failure')
          }
          return Reflect.apply(target, thisArg, args)
        },
      }),
    })
  })

  await page.reload()

  await expect(page.getByTestId('webgl-failure')).toBeVisible()
  await expect(
    page.getByText(/2D and PDF views are still available/),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Copy diagnostics' }),
  ).toBeVisible()

  await page.mouse.move(0, 0)
  await page.getByRole('button', { name: 'Switch to 2D view' }).click()
  await expect(page.locator('[id="2d-svg-view"]')).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'View 2D Map' }),
  ).toHaveAttribute('aria-pressed', 'false')
  await expect(
    page.getByRole('button', { name: 'View 3D Map' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: 'View 3D Map' })).toHaveCount(1)

  await page.mouse.move(0, 0)
  await page.getByRole('button', { name: 'View 3D Map' }).click()
  await expect(page.getByTestId('webgl-failure')).toBeVisible()
})
