import { openResizeShift } from './build-tools'
import { openDrawer } from './drawer'
import {
  expect,
  mapUrl,
  saveEvidence,
  saveLocatorEvidence,
  test,
  waitForAppReady,
} from './fixtures'
import { FIXTURE_HEXAGON_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import { openSettingsTab } from './settings'

async function mapPieces(page: import('@playwright/test').Page) {
  return page.evaluate(() => window.__TEST__?.listPieces() ?? [])
}

async function expectUniformPieceTranslation(
  page: import('@playwright/test').Page,
  previousPieces: Awaited<ReturnType<typeof mapPieces>>,
  expectZeroOrigin = true,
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
  if (expectZeroOrigin) {
    expect(snapshot?.mapOriginQ).toBe(0)
    expect(snapshot?.mapOriginR).toBe(0)
  }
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
const redoButton = (page: import('@playwright/test').Page) =>
  page.getByRole('button', { name: /^Redo/ }).first()

async function setTheme(
  page: import('@playwright/test').Page,
  theme: 'Light' | 'Dark',
) {
  const settings = await openSettingsTab(page, 'General')
  await settings.getByRole('combobox', { name: 'Theme' }).click()
  await page.getByRole('option', { name: theme, exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute(
    'data-theme',
    theme.toLowerCase(),
  )
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await page.evaluate(() => window.scrollTo(0, 0))
}

async function waitForMenuAnimation(page: import('@playwright/test').Page) {
  const menu = page.getByRole('dialog', {
    name: 'Convert Map Shape Fixture',
  })
  await expect.poll(async () => (await menu.boundingBox())?.x).toBe(0)
}

test('normalizes piece coordinates when converting to rectangle and hexagon', async ({
  page,
}) => {
  await page.goto(mapUrl(FIXTURE_HEXAGON_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)

  const originalPieces = await mapPieces(page)
  const originalInventory = await mapInventoryText(page)
  const originalUndoCount = await undoCount(page)
  await openResizeShift(page)

  const drawer = await openDrawer(page)
  const shapeControls = drawer.getByRole('region', { name: 'Map shape' })
  await expect(
    shapeControls.getByRole('button', { name: 'Convert to rectangle map' }),
  ).toBeVisible()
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

for (const viewport of [
  { name: 'phone', width: 360, height: 640 },
  { name: 'desktop', width: 1280, height: 800 },
]) {
  test(`converts map shapes from the menu at ${viewport.name} size`, async ({
    page,
  }) => {
    test.setTimeout(180_000)
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    })
    await page.goto(mapUrl(FIXTURE_HEXAGON_MAP, FIXTURE_PIECE_IDS))
    await waitForAppReady(page)
    await setTheme(page, 'Light')
    const lightDrawer = await openDrawer(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(() => page.evaluate(() => window.scrollX)).toBe(0)
    const lightShapeControls = lightDrawer.getByRole('region', {
      name: 'Map shape',
    })
    await expect(lightShapeControls.getByText('Shape: Hexagon')).toBeVisible()
    await expect(
      lightShapeControls.getByRole('button', {
        name: 'Convert to rectangle map',
      }),
    ).toBeVisible()
    await waitForMenuAnimation(page)
    await saveLocatorEvidence(
      page.getByRole('dialog', { name: 'Convert Map Shape Fixture' }),
      `map-menu-shape-${viewport.name}-light`,
    )
    await page.keyboard.press('Escape')
    await setTheme(page, 'Dark')
    const drawer = await openDrawer(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await expect.poll(() => page.evaluate(() => window.scrollX)).toBe(0)
    const shapeControls = drawer.getByRole('region', { name: 'Map shape' })
    await expect(shapeControls.getByText('Shape: Hexagon')).toBeVisible()
    for (const name of [
      'Edit Map Details',
      'Edit Personal Inventory',
      'View Map Inventory',
      'View Pieces Grid',
      'Adapt to my Collection',
    ]) {
      await expect(drawer.getByRole('button', { name })).toBeVisible()
    }
    await expect(
      shapeControls.getByRole('button', { name: 'Convert to rectangle map' }),
    ).toBeVisible()
    await expect(
      shapeControls.getByRole('button', { name: 'Convert to infinite' }),
    ).toBeVisible()
    await waitForMenuAnimation(page)
    await saveLocatorEvidence(
      page.getByRole('dialog', { name: 'Convert Map Shape Fixture' }),
      `map-menu-shape-${viewport.name}-dark`,
    )

    const conversions = [
      { from: 'Hexagon', to: 'Rectangle', button: 'Convert to rectangle map' },
      { from: 'Rectangle', to: 'Hexagon', button: 'Convert to hexagon map' },
      { from: 'Hexagon', to: 'Infinite', button: 'Convert to infinite' },
      { from: 'Infinite', to: 'Rectangle', button: 'Convert to rectangle map' },
      { from: 'Rectangle', to: 'Infinite', button: 'Convert to infinite' },
      { from: 'Infinite', to: 'Hexagon', button: 'Convert to hexagon map' },
    ] as const

    for (const [index, { from, to, button }] of conversions.entries()) {
      const originalPieces = await mapPieces(page)
      await expect(shapeControls.getByText(`Shape: ${from}`)).toBeVisible()
      await shapeControls.getByRole('button', { name: button }).click()
      await expect(shapeControls.getByText(`Shape: ${to}`)).toBeVisible()
      await waitForAppReady(page)
      await expectUniformPieceTranslation(page, originalPieces, false)

      await page.keyboard.press('Escape')
      await expect(drawer).toBeHidden()
      await undoButton(page).click()
      await waitForAppReady(page)
      expect(await mapPieces(page)).toEqual(originalPieces)
      const reopenedDrawer = await openDrawer(page)
      const reopenedShapeControls = reopenedDrawer.getByRole('region', {
        name: 'Map shape',
      })
      await expect(
        reopenedShapeControls.getByText(`Shape: ${from}`),
      ).toBeVisible()

      if (index < conversions.length - 1) {
        await page.keyboard.press('Escape')
        await expect(reopenedDrawer).toBeHidden()
        await redoButton(page).click()
        await waitForAppReady(page)
        const redoneDrawer = await openDrawer(page)
        await expect(
          redoneDrawer
            .getByRole('region', { name: 'Map shape' })
            .getByText(`Shape: ${to}`),
        ).toBeVisible()
      }
    }
  })
}
