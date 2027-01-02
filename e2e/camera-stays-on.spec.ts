import type { Page } from '@playwright/test'
import { clickPiece, expect, findPieceUid, test } from './fixtures'

/** Where the camera is. Its target already counts a move still to come. */
const cameraPosition = (page: Page) =>
  page.evaluate(() => JSON.stringify(window.__TEST__?.cameraPose()?.position))

/** With a key: a press of the mouse would bring a stuck camera back. */
async function expectCameraMoves(page: Page) {
  const before = await cameraPosition(page)
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => cameraPosition(page)).not.toBe(before)
}

test('a quick click on a piece leaves the camera on', async ({ page }) => {
  const uid = await findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 })
  await clickPiece(page, uid)
  await expect(page.getByTestId('app-status')).toContainText('1 selected')
  await expectCameraMoves(page)
})

test('moving a piece out of view leaves the camera on', async ({ page }) => {
  const uid = await findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 })
  await clickPiece(page, uid)
  // Zoomed in on it, so that a few steps take it to the edge of the view
  await page.getByRole('button', { name: 'Zoom to selected piece' }).click()
  const east = page.getByRole('button', {
    name: 'Move selected piece 1 hex east',
    exact: true,
  })
  for (let step = 0; step < 12 && (await east.isEnabled()); step++)
    await east.click()
  await expectCameraMoves(page)
})
