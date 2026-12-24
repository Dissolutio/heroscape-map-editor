import {
  closeBuildPicker,
  openResizeShift,
  pickPieceByName,
} from './build-tools'
import { openDrawer } from './drawer'
import {
  expect,
  findPieceUid,
  mapUrl,
  saveEvidence,
  test,
  waitForAppReady,
} from './fixtures'

const rectangleMap = {
  id: 'map-size-display',
  name: 'Map Size Display',
  author: '',
  shape: 'rectangle',
  width: 4,
  length: 3,
  originQ: 0,
  originR: 0,
  version: 1,
}

async function expectLengthLabelWithinDiagram(
  diagram: import('@playwright/test').Locator,
) {
  const diagramBounds = await diagram.boundingBox()
  const lengthLabelBounds = await diagram
    .locator('text')
    .filter({ hasText: 'Length' })
    .boundingBox()
  if (!diagramBounds || !lengthLabelBounds) {
    throw new Error('Could not measure the map size diagram')
  }

  expect(lengthLabelBounds.x).toBeGreaterThanOrEqual(diagramBounds.x)
  expect(lengthLabelBounds.x + lengthLabelBounds.width).toBeLessThanOrEqual(
    diagramBounds.x + diagramBounds.width,
  )
  expect(lengthLabelBounds.y).toBeGreaterThanOrEqual(diagramBounds.y)
  expect(lengthLabelBounds.y + lengthLabelBounds.height).toBeLessThanOrEqual(
    diagramBounds.y + diagramBounds.height,
  )
}

test('shows live map size controls and conversion across map dialogs', async ({
  page,
}) => {
  await page.goto(mapUrl(rectangleMap, []))
  await waitForAppReady(page)

  const resizePanel = await openResizeShift(page)
  const editSummary = resizePanel.getByTestId('map-size-summary')
  await expect(editSummary).toHaveCount(0)
  const lengthValue = page.getByTestId('map-size-length-value')
  const widthValue = page.getByTestId('map-size-width-value')
  await expect(lengthValue).toHaveText('3')
  await expect(widthValue).toHaveText('4')
  await expect(
    resizePanel.getByRole('button', { name: 'Convert to hexagon map' }),
  ).toHaveCount(0)

  await page
    .getByRole('button', { name: 'Add a row on the south side' })
    .click()
  await waitForAppReady(page)
  await expect(lengthValue).toHaveText('4')
  await expect(widthValue).toHaveText('4')
  await page
    .getByRole('button', { name: 'Add a column on the east side' })
    .click()
  await waitForAppReady(page)
  await expect(lengthValue).toHaveText('4')
  await expect(widthValue).toHaveText('5')
  await saveEvidence(page, 'map-size-display-edit-rectangle')

  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Map Details' }).click()
  const detailsDialog = page.getByRole('dialog', { name: 'Edit Map' })
  await expect(detailsDialog.getByTestId('map-size-summary')).toContainText(
    'Length 4 · Width 5 hexes',
  )
  await expect(detailsDialog.getByText('Shape: Rectangle')).toBeVisible()
  const detailsDiagram = detailsDialog.getByTestId('map-size-diagram')
  await expectLengthLabelWithinDiagram(detailsDiagram)
  await saveEvidence(page, 'map-size-display-details')
  await detailsDialog
    .getByRole('button', { name: 'Convert to hexagon map' })
    .click()
  await expect(
    detailsDialog.getByRole('button', { name: 'Convert to rectangle map' }),
  ).toBeVisible()
  await expect(detailsDialog.getByText('Shape: Hexagon')).toBeVisible()
  await expect(
    page.getByText(/Converted to a hexagon map \(size \d+\)/),
  ).toBeVisible()
  await detailsDialog.getByRole('button', { name: 'Cancel' }).click()
  await openResizeShift(page)
  await expect(page.getByTestId('map-size-length-value')).toHaveText(/^\d+$/)
  await expect(
    page.getByRole('button', { name: 'Add an outer ring' }),
  ).toBeVisible()
  await saveEvidence(page, 'map-size-display-edit-hexagon')

  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Map Details' }).click()
  const hexagonDetailsDialog = page.getByRole('dialog', { name: 'Edit Map' })
  await expect(hexagonDetailsDialog.getByText('Shape: Hexagon')).toBeVisible()
  await hexagonDetailsDialog
    .getByRole('button', { name: 'Convert to rectangle map' })
    .click()
  await expect(hexagonDetailsDialog.getByText('Shape: Rectangle')).toBeVisible()
  await expect(
    page.getByText(/Converted to a rectangle map \(\d+ × \d+\)/),
  ).toBeVisible()
  await hexagonDetailsDialog.getByRole('button', { name: 'Cancel' }).click()

  await openDrawer(page)
  await page.getByRole('button', { name: 'Create New Map' }).click()
  const newMapDialog = page.getByRole('dialog', { name: 'New Map' })
  const infiniteRadio = newMapDialog.getByRole('radio', { name: 'Infinite' })
  await expect(infiniteRadio).toBeChecked()
  await expect(
    newMapDialog.getByText('Infinite: the grid grows as you build'),
  ).toHaveCount(0)
  const infiniteDiagram = newMapDialog.getByTestId('infinite-map-diagram')
  await expect(infiniteDiagram).toBeVisible()
  await expect(infiniteDiagram).toHaveAttribute(
    'aria-label',
    'Infinite map showing a small built area on an expanding grid',
  )
  await expect(newMapDialog.getByRole('slider')).toHaveCount(0)
  await newMapDialog.getByRole('radio', { name: 'Rectangle' }).click()
  const createSummary = newMapDialog.getByTestId('map-size-summary')
  const diagram = newMapDialog.getByTestId('map-size-diagram')
  await expectLengthLabelWithinDiagram(diagram)
  await expect(createSummary).toContainText('Length 20 · Width 20 hexes')
  await expect(diagram).toHaveAttribute(
    'aria-label',
    (await createSummary.textContent()) ?? '',
  )
  const initialDiagramText = await diagram.textContent()

  const mapWidthSlider = newMapDialog.getByRole('slider', {
    name: 'Map width',
  })
  await mapWidthSlider.focus()
  await mapWidthSlider.press('ArrowRight')
  await expect(createSummary).toContainText('Length 20 · Width 21 hexes')
  await expect(diagram).toHaveAttribute(
    'aria-label',
    (await createSummary.textContent()) ?? '',
  )
  await expect.poll(() => diagram.textContent()).not.toBe(initialDiagramText)
  await saveEvidence(page, 'map-size-display-create')

  await newMapDialog.getByRole('radio', { name: 'Hexagon' }).click()
  await expect(newMapDialog.getByText('Hexes per side:')).toBeVisible()
  await expect(
    newMapDialog.getByRole('slider', { name: 'Hexes per side' }),
  ).toBeVisible()
})

test('keeps the Hexagon size marks readable at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  await openDrawer(page)
  await page.getByRole('button', { name: 'Create New Map' }).click()
  const dialog = page.getByRole('dialog', { name: 'New Map' })
  await dialog.getByRole('radio', { name: 'Hexagon' }).click()

  const small = await dialog.getByText('Small', { exact: true }).boundingBox()
  const medium = await dialog.getByText('Medium', { exact: true }).boundingBox()
  const large = await dialog.getByText('Large', { exact: true }).boundingBox()
  expect(small).not.toBeNull()
  expect(medium).not.toBeNull()
  expect(large).not.toBeNull()
  if (!small || !medium || !large) {
    throw new Error('Hexagon size marks are missing')
  }
  const overlaps = (
    first: NonNullable<typeof small>,
    second: NonNullable<typeof small>,
  ) =>
    first.x < second.x + second.width &&
    first.x + first.width > second.x &&
    first.y < second.y + second.height &&
    first.y + first.height > second.y
  expect(overlaps(small, medium)).toBe(false)
  expect(overlaps(medium, large)).toBe(false)
})

test('trims padded maps and normalizes piece coordinates', async ({ page }) => {
  const paddedMap = {
    id: 'trim-map',
    name: 'Trim Map',
    author: '',
    shape: 'rectangle',
    width: 8,
    length: 8,
    originQ: 0,
    originR: 0,
    version: 1,
  }
  await page.goto(mapUrl(paddedMap, ['0~2~2~0~g1']))
  await waitForAppReady(page)

  await openResizeShift(page)

  const pieceUID = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 2,
    r: 2,
  })
  if (!pieceUID) throw new Error('Trim test piece is not rendered')
  const beforePiece = await page.evaluate(
    (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
    pieceUID,
  )
  const beforeConflictCount = await page.evaluate(
    () => window.__TEST__?.snapshot().conflictedPieceCount ?? 0,
  )
  await page.getByRole('button', { name: 'Trim map' }).click()
  await waitForAppReady(page)

  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Map Details' }).click()
  const detailsDialog = page.getByRole('dialog', { name: 'Edit Map' })
  await expect(detailsDialog.getByTestId('map-size-summary')).not.toContainText(
    'Length 8',
  )

  const afterPiece = await page.evaluate(
    (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
    pieceUID,
  )
  expect(afterPiece).not.toEqual(beforePiece)
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().mapOriginQ))
    .toBe(0)
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().mapOriginR))
    .toBe(0)
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__TEST__?.snapshot().conflictedPieceCount ?? 0,
      ),
    )
    .toBe(beforeConflictCount)

  await detailsDialog.getByRole('button', { name: 'Cancel' }).click()
  await openResizeShift(page)
  await expect(page.getByTestId('map-size-length-value')).toHaveText(/^[1-8]$/)
  await expect(page.getByTestId('map-size-width-value')).toHaveText(/^[1-8]$/)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Control+z')
  await openResizeShift(page)
  await expect(page.getByTestId('map-size-length-value')).toHaveText('8')
  await expect(page.getByTestId('map-size-width-value')).toHaveText('8')
})

test('Resize / Shift refuses an edge move and lets the next valid shift be undone', async ({
  page,
}) => {
  await page.goto(mapUrl(rectangleMap, ['0~0~0~0~g1']))
  await waitForAppReady(page)
  const pieces = () => page.evaluate(() => window.__TEST__?.listPieces())
  const original = await pieces()
  expect(original).toHaveLength(1)
  const undo = page.getByRole('button', { name: /^Undo \(/ })
  const beforeHistory = await undo.getAttribute('aria-label')
  let panel = await openResizeShift(page)
  await panel
    .getByRole('button', { name: 'Move all pieces 1 hex west', exact: true })
    .click()
  await expect(
    page.getByText('Shift refused. A piece or marker would go off the map.'),
  ).toBeVisible()
  expect(await pieces()).toEqual(original)
  // A refused shift adds no undo step.
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  expect(await undo.getAttribute('aria-label')).toBe(beforeHistory)
  panel = await openResizeShift(page)
  await panel
    .getByRole('button', { name: 'Move all pieces 1 hex east', exact: true })
    .click()
  await expect.poll(pieces).toMatchObject([{ pieceCoords: { q: 1, r: 0 } }])
  await page.keyboard.press('Escape')
  await expect(panel).toBeHidden()
  await undo.click()
  await expect.poll(pieces).toEqual(original)
})

test('desktop build dock changes the active piece, size, rotation and level', async ({
  page,
}) => {
  await page.goto(mapUrl(rectangleMap, ['0~0~0~0~g1']))
  await waitForAppReady(page)
  const dock = await pickPieceByName(page, 'Sand')
  // Search takes the pieces' place until it is closed.
  await closeBuildPicker(page)
  const size = dock.getByRole('button', {
    name: '2-hex Sand',
    exact: true,
  })
  await size.dblclick()
  await expect(size).toHaveAttribute('aria-pressed', 'true')
  const rotation = dock.getByRole('button', {
    name: '1-times rotated 60 degrees',
    exact: true,
  })
  await rotation.press('Enter')
  await expect(rotation).toHaveAttribute('aria-pressed', 'true')
  const level = dock.getByRole('spinbutton', { name: 'Viewing level' })
  await level.fill('0')
  await expect(level).toHaveValue('0')
  await expect(
    page.getByRole('region', { name: 'Resize / Shift' }),
  ).toHaveCount(0)
})
