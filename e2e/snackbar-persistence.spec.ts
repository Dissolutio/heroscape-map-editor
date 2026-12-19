import { expect, test, waitForAppReady } from './fixtures'

const hexMap = {
  id: 'dropped-piece-test',
  name: 'Dropped Piece Test',
  author: '',
  version: 1,
  shape: 'rectangle',
  width: 8,
  length: 8,
}

test('dropped-piece load warnings persist until dismissed', async ({
  page,
}) => {
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)

  await page.locator('#jsonupload').setInputFiles({
    name: 'dropped-piece-test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        hexMap,
        boardPieces: [
          {
            uid: 'future-piece',
            inventoryID: 'zz-from-the-future',
            altitude: 0,
            rotation: 0,
            pieceCoords: { q: 2, r: 2, s: -4 },
          },
        ],
      }),
    ),
  })

  const warning = page.getByRole('alert').filter({
    hasText: 'Skipped 1 unknown piece',
  })
  await expect(warning).toBeVisible()
  await expect(warning).toContainText(
    'Updating the app may let you load unknown pieces.',
  )

  await page.waitForTimeout(5000)
  await expect(warning).toBeVisible()

  await warning.getByRole('button', { name: 'Dismiss' }).click()
  await expect(warning).toBeHidden()
})
