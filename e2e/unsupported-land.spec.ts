import {
  clickHex,
  clickPiece,
  expect,
  findPieceUid,
  mapUrl,
  setPen,
  test,
  waitForAppReady,
  waitForPopupsClosed,
} from './fixtures'
import { openSettingsTab } from './settings'

/**
 * Deleting the tile under a stack turns the tile on top amber
 * (unsupported), and undo clears it. The bottom is a 3-hex tile so its
 * origin stays uncovered and clickable; the top goes on another of its
 * hexes.
 */
const hexMap = {
  id: 'unsupported-land',
  name: 'Unsupported Land',
  author: '',
  version: 1,
  shape: 'rectangle',
  width: 8,
  length: 8,
}

// g3 at (2, 2), rotation 0, covers (2, 2), (3, 2) and (2, 3).
const BOTTOM_ID = '0~2~2~0~g3'
const TOP_AT = { q: 3, r: 2 }

const snapshot = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__TEST__?.snapshot())

async function setBirdsEyeLook(
  page: import('@playwright/test').Page,
  look: 'Models' | 'Flat tiles',
) {
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: "Bird's eye" }).click()
  await settings.getByRole('combobox', { name: "Bird's eye look" }).click()
  await page.getByRole('option', { name: look }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
}

for (const look of ['Free camera', 'Flat tiles'] as const) {
  test(`deleting the tile under a tile flags the top one, and undo clears it (${look})`, async ({
    page,
  }) => {
    await page.goto(mapUrl(hexMap, [BOTTOM_ID]))
    await waitForAppReady(page)
    if (look === 'Flat tiles') await setBirdsEyeLook(page, look)
    const bottom = await findPieceUid(page, { inventoryID: 'g3', q: 2, r: 2 })

    if (look === 'Flat tiles') await page.keyboard.press('PageUp')

    // Place a tile on the tile with the real pen.
    await setPen(page, 'g', 1)
    await clickHex(page, { ...TOP_AT, altitude: 1 })
    await expect.poll(async () => (await snapshot(page))?.pieceCount).toBe(2)
    const top = await findPieceUid(page, { inventoryID: 'g1', ...TOP_AT })
    const placed = await page.evaluate(() => window.__TEST__?.listPieces())
    expect(placed?.find((piece) => piece.uid === top)?.altitude).toBe(1)
    expect((await snapshot(page))?.unsupportedPieceUIDs).toEqual([])

    // Select the bottom tile and delete it through the UI.
    if (look === 'Flat tiles') {
      await page.getByRole('button', { name: 'View level 1' }).click()
    }
    await setPen(page, 'select', 1)
    await clickPiece(page, bottom)
    await expect
      .poll(async () => (await snapshot(page))?.selectedPieceIDs)
      .toEqual([bottom])
    await page.getByRole('button', { name: /delete piece/i }).click()
    await expect.poll(async () => (await snapshot(page))?.pieceCount).toBe(1)
    await expect
      .poll(async () => (await snapshot(page))?.unsupportedPieceUIDs)
      .toEqual([top])
    if (look === 'Flat tiles') {
      await page.getByRole('button', { name: 'View level 2' }).click()
    }
    await expect
      .poll(async () => (await snapshot(page))?.problemOutlineUIDs)
      .toContain(top)

    // Undo brings the bottom back and clears the flag.
    await page.keyboard.press('Control+z')
    await expect.poll(async () => (await snapshot(page))?.pieceCount).toBe(2)
    await expect
      .poll(async () => (await snapshot(page))?.unsupportedPieceUIDs)
      .toEqual([])
  })
}

test('loading a floating tile explains it and selects it from the menu', async ({
  page,
}) => {
  const warning = "1 piece isn't held up. It's marked in amber."
  await page.addInitScript((text) => {
    const seen = new Set<Element>()
    const observer = new MutationObserver(() => {
      for (const alert of document.querySelectorAll('[role="alert"]')) {
        if (alert.textContent?.trim() === text) seen.add(alert)
      }
      if (document.documentElement) {
        document.documentElement.dataset.unsupportedWarningCount = String(
          seen.size,
        )
      }
    })
    observer.observe(document, { childList: true, subtree: true })
  }, warning)
  await page.goto(mapUrl(hexMap, ['1~2~2~0~g1']), {
    waitUntil: 'domcontentloaded',
  })
  const message = page.getByText(warning, { exact: true })
  await expect(message).toHaveCount(1)
  await expect(message).toBeVisible()
  await waitForAppReady(page)

  const floating = await findPieceUid(page, { inventoryID: 'g1', q: 2, r: 2 })
  await clickPiece(page, floating)
  await expect(
    page
      .locator('.selected-piece-readout')
      .getByText('Unsupported: Nothing under it'),
  ).toBeVisible()

  // Selecting opens the selected-piece card, which can resize the canvas.
  // Read the piece's position only once the app has settled.
  await waitForAppReady(page)
  const point = await page.evaluate(
    (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
    floating,
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!point || !canvas) throw new Error('Floating piece is not on screen')
  await page.mouse.click(canvas.x + point.x, canvas.y + point.y, {
    button: 'right',
  })
  await expect(
    page.getByRole('menu', { name: 'Piece selection actions' }),
  ).toBeVisible()
  // Keep the pointer off the menu item until the click, as the
  // selection-context-menu spec does.
  await page.mouse.move(0, 0)
  await page
    .getByRole('menuitem', { name: 'Select unsupported', exact: true })
    .click()
  await waitForPopupsClosed(page)
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([floating])
  await expect(page.locator('html')).toHaveAttribute(
    'data-unsupported-warning-count',
    '1',
  )
})
