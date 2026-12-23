import { openResizeShift } from './build-tools'
import { openDrawer } from './drawer'
import { expect, mapUrl, saveEvidence, test, waitForAppReady } from './fixtures'
import { FIXTURE_HEXAGON_MAP, FIXTURE_PIECE_IDS } from './fixture-map'

async function mapPieces(page: import('@playwright/test').Page) {
  return page.evaluate(() => window.__TEST__?.listPieces() ?? [])
}

async function expectUniformPieceTranslation(
  page: import('@playwright/test').Page,
  previousPieces: Awaited<ReturnType<typeof mapPieces>>,
) {
  const nextPieces = await mapPieces(page)
  expect(nextPieces).toHaveLength(previousPieces.length)
  const previousByUID = new Map(
    previousPieces.map((piece) => [piece.uid, piece]),
  )
  const firstPiece = nextPieces[0]
  const firstPrevious = firstPiece
    ? previousByUID.get(firstPiece.uid)
    : undefined
  if (!firstPiece || !firstPrevious) {
    throw new Error('Expected pieces before and after map conversion')
  }
  const offset = {
    q: firstPiece.pieceCoords.q - firstPrevious.pieceCoords.q,
    r: firstPiece.pieceCoords.r - firstPrevious.pieceCoords.r,
    s: firstPiece.pieceCoords.s - firstPrevious.pieceCoords.s,
  }

  for (const piece of nextPieces) {
    const previous = previousByUID.get(piece.uid)
    if (!previous) throw new Error(`Missing piece ${piece.uid}`)
    expect(piece).toMatchObject({
      inventoryID: previous.inventoryID,
      altitude: previous.altitude,
      rotation: previous.rotation,
      pieceCoords: {
        q: previous.pieceCoords.q + offset.q,
        r: previous.pieceCoords.r + offset.r,
        s: previous.pieceCoords.s + offset.s,
      },
    })
  }
  const snapshot = await page.evaluate(() => window.__TEST__?.snapshot())
  expect(snapshot?.mapOriginQ).toBe(0)
  expect(snapshot?.mapOriginR).toBe(0)
  return { nextPieces, offset }
}

async function mapInventoryText(page: import('@playwright/test').Page) {
  await page.keyboard.press('k')
  const dialog = page.getByRole('dialog', { name: 'View Map Inventory' })
  await expect(dialog).toBeVisible()
  const text = await dialog.innerText()
  await dialog.getByRole('button', { name: 'Close' }).click()
  return text
}

async function undoCount(page: import('@playwright/test').Page) {
  const label = await page
    .getByRole('button', { name: /^Undo \(/ })
    .getAttribute('aria-label')
  const count = label?.match(/\d+/)?.[0]
  if (!count) throw new Error('Could not read the undo history count')
  return Number(count)
}

const undoButton = (page: import('@playwright/test').Page) =>
  page.getByRole('button', { name: /^Undo/ }).first()

test('normalizes piece coordinates when converting to rectangle and hexagon', async ({
  page,
}) => {
  await page.goto(mapUrl(FIXTURE_HEXAGON_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)

  const originalPieces = await mapPieces(page)
  const originalInventory = await mapInventoryText(page)
  const originalUndoCount = await undoCount(page)
  await openResizeShift(page)

  await expect(
    page.getByRole('button', { name: 'Convert to rectangle map' }),
  ).toHaveCount(0)
  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Map Details' }).click()
  const detailsDialog = page.getByRole('dialog', { name: 'Edit Map' })
  await detailsDialog
    .getByRole('button', { name: 'Convert to rectangle map' })
    .click()
  await expect(
    page.getByText(/Converted to a rectangle map \(\d+ × \d+\)/),
  ).toBeVisible()
  await waitForAppReady(page)
  await saveEvidence(page, 'convert-map-shape-rectangle')

  const { nextPieces: rectanglePieces, offset } =
    await expectUniformPieceTranslation(page, originalPieces)
  expect(offset).toEqual({ q: 1, r: -1, s: 0 })
  await detailsDialog.getByRole('button', { name: 'Cancel' }).click()
  expect(await mapInventoryText(page)).toBe(originalInventory)
  expect(await undoCount(page)).toBe(originalUndoCount + 1)

  await openResizeShift(page)
  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Map Details' }).click()
  const rectangleDetailsDialog = page.getByRole('dialog', { name: 'Edit Map' })
  await rectangleDetailsDialog
    .getByRole('button', { name: 'Convert to hexagon map' })
    .click()
  await expect(
    page.getByText(/Converted to a hexagon map \(size \d+\)/),
  ).toBeVisible()
  await waitForAppReady(page)
  await saveEvidence(page, 'convert-map-shape-hexagon')

  await expectUniformPieceTranslation(page, rectanglePieces)
  await rectangleDetailsDialog.getByRole('button', { name: 'Cancel' }).click()
  expect(await mapInventoryText(page)).toBe(originalInventory)
  expect(await undoCount(page)).toBe(originalUndoCount + 2)
})

test('converts to and from infinite without moving content or the camera', async ({
  page,
}) => {
  const rectangleMap = {
    id: 'convert-infinite-e2e',
    name: 'Convert Infinite E2E',
    author: '',
    version: 1,
    shape: 'rectangle',
    width: 1,
    length: 1,
    originQ: 0,
    originR: 0,
  }
  await page.goto(mapUrl(rectangleMap, ['0~0~0~0~g1']))
  await waitForAppReady(page)

  const originalPieces = await mapPieces(page)
  const originalPiece = originalPieces[0]
  if (!originalPiece) throw new Error('Expected the original map piece')
  const originalScreenPosition = await page.evaluate(
    (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
    originalPiece.uid,
  )
  const originalCameraPose = await page.evaluate(
    () => window.__TEST__?.cameraPose() ?? null,
  )

  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Map Details' }).click()
  const detailsDialog = page.getByRole('dialog', { name: 'Edit Map' })
  await detailsDialog
    .getByRole('button', { name: 'Convert to infinite' })
    .click()
  await waitForAppReady(page)
  await expect(detailsDialog.getByTestId('map-size-summary')).toContainText(
    'Infinite',
  )
  expect(await mapPieces(page)).toEqual(originalPieces)
  expect(
    await page.evaluate(
      (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
      originalPiece.uid,
    ),
  ).toEqual(originalScreenPosition)
  expect(
    await page.evaluate(() => window.__TEST__?.cameraPose() ?? null),
  ).toEqual(originalCameraPose)

  const fartherPiece = await page.evaluate(
    () =>
      window.__TEST__?.paintPiece('g1', { q: 10, r: 0, s: -10 }, 0) ?? false,
  )
  expect(fartherPiece).toBe(true)
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
    .toBe(2)
  await detailsDialog.getByRole('button', { name: 'Cancel' }).click()
  await undoButton(page).click()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
    .toBe(1)
  await undoButton(page).click()
  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Map Details' }).click()
  const boundedDetailsDialog = page.getByRole('dialog', { name: 'Edit Map' })
  await expect(boundedDetailsDialog.getByText('Shape: Rectangle')).toBeVisible()

  await boundedDetailsDialog
    .getByRole('button', { name: 'Convert to infinite' })
    .click()
  await waitForAppReady(page)
  await boundedDetailsDialog
    .getByRole('button', { name: 'Convert to rectangle map' })
    .click()
  await waitForAppReady(page)
  await expect(boundedDetailsDialog.getByText('Shape: Rectangle')).toBeVisible()
  expect(await mapPieces(page)).toEqual(originalPieces)
  expect(
    await page.evaluate(
      (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
      originalPiece.uid,
    ),
  ).toEqual(originalScreenPosition)
  expect(
    await page.evaluate(() => window.__TEST__?.cameraPose() ?? null),
  ).toEqual(originalCameraPose)
})
