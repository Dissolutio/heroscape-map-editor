import {
  clickPiece,
  expect,
  findPieceUid,
  FIXTURE_URL,
  test,
  waitForAppReady,
} from './fixtures'

const pieces = (page: import('@playwright/test').Page) =>
  page.evaluate(() =>
    window.__TEST__
      ?.listPieces()
      .map(
        ({ inventoryID, pieceCoords, altitude, rotation }) =>
          `${inventoryID}@${pieceCoords.q},${pieceCoords.r},${altitude},${rotation}`,
      )
      .sort(),
  )

test('an edited map is still there after a reload', async ({ page }) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const before = await pieces(page)
  const uid = await findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 })
  await clickPiece(page, uid)
  await page.keyboard.press('Delete')
  await expect.poll(() => pieces(page)).not.toEqual(before)
  const edited = await pieces(page)

  // Without the share link, so the map can only come from the browser.
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  await expect.poll(() => pieces(page)).toEqual(edited)
})
