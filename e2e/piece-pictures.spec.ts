import { openBuildPicker } from './build-tools'
import { expect, FIXTURE_URL, test, waitForAppReady } from './fixtures'

test('the Build dock shows pictures of the models, and the symbol where a file is missing', async ({
  page,
}) => {
  await page.route('**/piece-icons/tr11.webp', (route) =>
    route.fulfill({ status: 404 }),
  )
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const dock = await openBuildPicker(page)
  const picker = dock.getByRole('region', { name: 'Piece picker' })
  const families = picker.getByRole('navigation', { name: 'Piece families' })

  // Family buttons: a picture, except the flat shapes of land and map marks.
  const loadedPicture = '.piece-picture[data-loaded="true"] img'
  await expect(
    families
      .getByRole('button', { name: 'Fortress', exact: true })
      .locator(loadedPicture),
  ).toBeVisible()
  for (const name of ['Land', 'Map marks']) {
    const family = families.getByRole('button', { name, exact: true })
    await expect(family.locator('svg')).toBeVisible()
    await expect(family.locator('img')).toHaveCount(0)
  }

  await families
    .getByRole('button', { name: 'Trees and plants', exact: true })
    .click()
  const trees = picker.getByRole('region', { name: 'Trees and plants' })
  const shown = trees.getByRole('button', {
    name: 'Evergreen Tree (10)',
    exact: true,
  })
  const missing = trees.getByRole('button', {
    name: 'Evergreen Tree (11)',
    exact: true,
  })
  await expect(shown.locator(loadedPicture)).toBeVisible()
  await expect(shown.locator('svg')).toHaveCount(0)
  expect(
    await shown
      .locator('img')
      .evaluate((image: HTMLImageElement) => image.naturalWidth),
  ).toBe(192)

  // The missing picture's symbol takes the same space, so nothing moves.
  await expect(missing.locator('.piece-picture svg')).toBeVisible()
  await expect(missing.locator('.piece-picture')).toHaveAttribute(
    'data-loaded',
    'false',
  )
  const size = async (button: typeof shown) => {
    const box = await button.locator('.piece-picture').boundingBox()
    return [box?.width, box?.height]
  }
  expect(await size(missing)).toEqual([40, 40])
  expect(await size(shown)).toEqual([40, 40])
})
