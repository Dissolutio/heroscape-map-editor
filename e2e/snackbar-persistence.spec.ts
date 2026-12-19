import { clickPiece, expect, test, waitForAppReady } from './fixtures'

const hexMap = {
  id: 'dropped-piece-test',
  name: 'Dropped Piece Test',
  author: '',
  version: 1,
  shape: 'rectangle',
  width: 8,
  length: 8,
}

async function loadDroppedPieceMap(page: import('@playwright/test').Page) {
  await page.locator('#jsonupload').setInputFiles({
    name: 'dropped-piece-test.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        hexMap,
        boardPieces: [
          {
            uid: 'known-piece',
            inventoryID: 'g1',
            altitude: 0,
            rotation: 0,
            pieceCoords: { q: 2, r: 2, s: -4 },
          },
          {
            uid: 'future-piece',
            inventoryID: 'zz-from-the-future',
            altitude: 0,
            rotation: 0,
            pieceCoords: { q: 3, r: 2, s: -5 },
          },
        ],
        savedSelections: [
          { id: 'pinned', name: 'Pinned group', pieceUIDs: ['known-piece'] },
        ],
      }),
    ),
  })
}

test('dropped-piece load warnings persist until dismissed', async ({
  page,
}) => {
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  await loadDroppedPieceMap(page)

  const warning = page.getByRole('alert').filter({
    hasText: 'Skipped 1 unknown piece',
  })
  await expect(warning).toBeVisible()
  await expect(warning).toBeInViewport({ ratio: 1 })
  await expect(warning).toContainText(
    'Updating the app may let you load unknown pieces.',
  )

  await page.waitForTimeout(5000)
  await expect(warning).toBeVisible()

  await warning.getByRole('button', { name: 'Dismiss' }).click()
  await expect(warning).toBeHidden()
})

test('important messages clear the controls across viewport sizes', async ({
  page,
}) => {
  for (const viewport of [
    { width: 1280, height: 900 },
    { width: 601, height: 900 },
    { width: 700, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport)
    await page.goto('/hs?e2e=1')
    await waitForAppReady(page)
    await loadDroppedPieceMap(page)

    const warning = page.getByRole('alert').filter({
      hasText: 'Skipped 1 unknown piece',
    })
    await expect(warning).toBeVisible()
    await expect(warning).toBeInViewport({ ratio: 1 })
    await clickPiece(page, 'known-piece')
    const controls = [
      { name: 'header', locator: page.getByRole('banner') },
      {
        name: 'control tabs',
        locator: page.getByRole('tablist', { name: 'control tabs' }),
      },
      { name: 'control panel', locator: page.getByRole('tabpanel') },
      {
        name: 'action log',
        locator: page.getByRole('region', { name: 'Action log' }),
      },
      {
        name: 'selected-piece card',
        locator: page.getByRole('button', { name: 'Save selection' }),
      },
    ]
    for (const { locator } of controls) await expect(locator).toBeVisible()

    const boxes = await Promise.all(
      [warning, ...controls.map(({ locator }) => locator)].map((locator) =>
        locator.boundingBox(),
      ),
    )
    const [messageBox, ...controlBoxes] = boxes
    if (!messageBox || controlBoxes.some((box) => !box)) {
      throw new Error('Expected message and control bounds')
    }

    for (const [index, controlBox] of controlBoxes.entries()) {
      if (!controlBox) continue
      const intersects =
        messageBox.x < controlBox.x + controlBox.width &&
        messageBox.x + messageBox.width > controlBox.x &&
        messageBox.y < controlBox.y + controlBox.height &&
        messageBox.y + messageBox.height > controlBox.y
      expect(
        intersects,
        `Important message intersects ${controls[index].name}: ${JSON.stringify(
          { messageBox, controlBox, viewport },
        )}`,
      ).toBe(false)
    }
    await expect
      .poll(() =>
        warning.evaluate((element) => getComputedStyle(element).pointerEvents),
      )
      .toBe('none')

    await warning.getByRole('button', { name: 'Dismiss' }).click()
    await expect(warning).toBeHidden()
  }
})

test('unsupported file-drop warnings auto-hide', async ({ page }) => {
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  await page.evaluate(() => {
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(
      new File(['notes'], 'notes.txt', { type: 'text/plain' }),
    )
    document.body.dispatchEvent(
      new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
      }),
    )
  })

  const warning = page.getByText('Drop one map file: .json, .gz, .hsc or .pdf')
  await expect(warning).toBeVisible()
  await page.waitForTimeout(3500)
  await expect(warning).toBeHidden()
})
