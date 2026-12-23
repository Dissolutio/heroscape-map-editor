import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  clickHex,
  clickPiece,
  expect,
  findPieceUid,
  mapUrl,
  recordRotationPresentations,
  setPen,
  test,
  waitForAppReady,
  waitForStillMap,
} from './fixtures'
import { openSettingsTab } from './settings'

const EMPTY_MAP_URL = mapUrl(FIXTURE_HEX_MAP, [])
const undoButton = (page: import('@playwright/test').Page) =>
  page.getByRole('button', { name: /^Undo \(/ })
const redoButton = (page: import('@playwright/test').Page) =>
  page.getByRole('button', { name: /^Redo \(/ })
const undoCount = async (page: import('@playwright/test').Page) =>
  Number((await undoButton(page).getAttribute('aria-label'))?.match(/\d+/)?.[0])

async function moveToCanvasPoint(
  page: import('@playwright/test').Page,
  point: { x: number; y: number } | null,
) {
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas || !point) throw new Error('Canvas target is unavailable')
  await page.mouse.move(canvas.x + point.x, canvas.y + point.y)
}

test('placement wheel rotates before placing without consuming undo history', async ({
  page,
}) => {
  await page.goto(EMPTY_MAP_URL)
  await waitForAppReady(page)
  await setPen(page, 'g', 1, 0)
  const previousPiece = { q: 0, r: 2, altitude: 0 }
  await clickHex(page, previousPiece)
  await setPen(page, 'g', 3, 0)
  const target = { q: 1, r: 3, altitude: 0 }
  const point = await page.evaluate(
    (hex) => window.__TEST__?.screenPosOfHex(hex) ?? null,
    target,
  )
  await moveToCanvasPoint(page, point)
  await page.mouse.wheel(0, 100)
  await expect(page.getByRole('button', { name: 'Got it' })).toBeVisible()

  await clickHex(page, target)
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find(
        (piece) =>
          piece.inventoryID === 'g3' &&
          piece.pieceCoords.q === target.q &&
          piece.pieceCoords.r === target.r,
      )?.rotation
    })
    .toBe(1)

  const piecesBeforeUndo = await page.evaluate(() =>
    window.__TEST__?.listPieces(),
  )
  expect(piecesBeforeUndo?.some((piece) => piece.inventoryID === 'g3')).toBe(
    true,
  )
  expect(piecesBeforeUndo?.some((piece) => piece.inventoryID === 'g1')).toBe(
    true,
  )
  await undoButton(page).click()
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.some((piece) => piece.inventoryID === 'g3')
    })
    .toBe(false)
  await undoButton(page).click()
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.some((piece) => piece.inventoryID === 'g1')
    })
    .toBe(false)
})

test('pen preview rotation is presentation-only before placement', async ({
  page,
}) => {
  await page.goto(EMPTY_MAP_URL)
  await waitForAppReady(page)
  await setPen(page, 'g', 1, 0)
  const previousPiece = { q: 0, r: 2, altitude: 0 }
  await clickHex(page, previousPiece)
  await setPen(page, 'g', 1, 0)
  await waitForStillMap(page)
  const target = { q: 1, r: 3, altitude: 0 }
  const point = await page.evaluate(
    (hex) => window.__TEST__?.screenPosOfHex(hex) ?? null,
    target,
  )
  await moveToCanvasPoint(page, point)
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().hoveredHex))
    .toEqual({ q: target.q, r: target.r })
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__TEST__
          ?.rotationPresentations()
          .some((presentation) => presentation.kind === 'preview'),
      ),
    )
    .toBe(true)
  const turnFrames = await recordRotationPresentations(page)
  // A 1-hex tile has no rotation buttons: it looks the same at every turn.
  await page.keyboard.press('q')
  await expect
    .poll(async () =>
      (await turnFrames()).some(
        (presentation) =>
          presentation.kind === 'preview' &&
          Math.abs(presentation.rotationOffset ?? 0) > 0.01,
      ),
    )
    .toBe(true)

  await clickHex(page, target)
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find(
        (piece) =>
          piece.inventoryID === 'g1' &&
          piece.pieceCoords.q === target.q &&
          piece.pieceCoords.r === target.r,
      )?.rotation
    })
    .toBe(1)

  const piecesBeforeUndo = await page.evaluate(() =>
    window.__TEST__?.listPieces(),
  )
  expect(
    piecesBeforeUndo?.filter((piece) => piece.inventoryID === 'g1'),
  ).toHaveLength(2)
  await undoButton(page).click()
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.some(
        (piece) =>
          piece.inventoryID === 'g1' &&
          piece.pieceCoords.q === target.q &&
          piece.pieceCoords.r === target.r,
      )
    })
    .toBe(false)
  await undoButton(page).click()
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.some((piece) => piece.inventoryID === 'g1')
    })
    .toBe(false)
})

test('selection wheel turns share one undo step', async ({ page }) => {
  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })

  await clickPiece(page, uid)
  const before = await page.evaluate(
    (id) => window.__TEST__?.listPieces().find((piece) => piece.uid === id),
    uid,
  )
  if (!before) throw new Error('Selected piece is missing')
  const undos = await undoCount(page)
  const point = await page.evaluate(
    (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
    uid,
  )
  await moveToCanvasPoint(page, point)

  for (let turn = 1; turn <= 3; turn += 1) {
    await page.mouse.wheel(0, 100)
    if (turn < 3) await page.waitForTimeout(125)
  }
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === uid)?.rotation
    })
    .toBe((before.rotation + 3) % 6)
  expect(await undoCount(page)).toBe(undos + 1)

  await undoButton(page).click()
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === uid)?.rotation
    })
    .toBe(before.rotation)
})

test('selection rotation presents a tween while canonical state updates immediately', async ({
  page,
}) => {
  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, uid)
  const point = await page.evaluate(
    (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
    uid,
  )
  await moveToCanvasPoint(page, point)
  const turnFrames = await recordRotationPresentations(page)
  await page.mouse.wheel(0, 100)

  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === uid)?.rotation
    })
    .toBe(1)
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  await expect
    .poll(async () =>
      (await turnFrames()).some(
        (presentation) =>
          presentation.kind === 'placed' &&
          presentation.uid === uid &&
          presentation.matrix.some(
            (value, index) => Math.abs(value - identity[index]) > 0.001,
          ),
      ),
    )
    .toBe(true)
  await expect
    .poll(async () =>
      page.evaluate(
        (id) =>
          window.__TEST__
            ?.rotationPresentations()
            .some(
              (presentation) =>
                presentation.kind === 'placed' && presentation.uid === id,
            ),
        uid,
      ),
    )
    .toBe(false)

  await undoButton(page).click()
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === uid)?.rotation
    })
    .toBe(0)

  await redoButton(page).click()
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === uid)?.rotation
    })
    .toBe(1)
})

test('selection turns back to its starting angle leave no undo step', async ({
  page,
}) => {
  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, uid)
  const before = await page.evaluate(
    (id) => window.__TEST__?.listPieces().find((piece) => piece.uid === id),
    uid,
  )
  if (!before) throw new Error('Selected piece is missing')
  const undos = await undoCount(page)
  await moveToCanvasPoint(
    page,
    await page.evaluate(
      (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
      uid,
    ),
  )

  await page.mouse.wheel(0, 100)
  await page.waitForTimeout(125)
  await page.mouse.wheel(0, -100)

  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === uid)?.rotation
    })
    .toBe(before.rotation)
  expect(await undoCount(page)).toBe(undos)
})

test('a pause longer than 1.5 seconds starts a separate undo step', async ({
  page,
}) => {
  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, uid)
  const undos = await undoCount(page)
  const point = await page.evaluate(
    (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
    uid,
  )
  await moveToCanvasPoint(page, point)

  await page.mouse.wheel(0, 100)
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === uid)?.rotation
    })
    .toBe(1)
  await page.waitForTimeout(1600)
  await page.mouse.wheel(0, 100)

  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === uid)?.rotation
    })
    .toBe(2)
  expect(await undoCount(page)).toBe(undos + 2)
})

test('a key press interrupts the selection undo group', async ({ page }) => {
  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, uid)
  const undos = await undoCount(page)
  await moveToCanvasPoint(
    page,
    await page.evaluate(
      (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
      uid,
    ),
  )

  await page.mouse.wheel(0, 100)
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === uid)?.rotation
    })
    .toBe(1)
  await page.keyboard.press('Shift')
  await page.waitForTimeout(125)
  await page.mouse.wheel(0, 100)

  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === uid)?.rotation
    })
    .toBe(2)
  expect(await undoCount(page)).toBe(undos + 2)
})

test('Ctrl-wheel zooms instead of rotating a selection', async ({ page }) => {
  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, uid)
  const before = await page.evaluate(() => window.__TEST__?.cameraPose())
  const point = await page.evaluate(
    (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
    uid,
  )
  await moveToCanvasPoint(page, point)
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, 100)
  await page.keyboard.up('Control')

  await expect
    .poll(async () => page.evaluate(() => window.__TEST__?.cameraPose()))
    .not.toEqual(before)
  expect(
    await page.evaluate(
      (id) =>
        window.__TEST__?.listPieces().find((piece) => piece.uid === id)
          ?.rotation,
      uid,
    ),
  ).toBe(0)
})

test('Got it dismisses the rotation hint after reload', async ({ page }) => {
  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, uid)
  await moveToCanvasPoint(
    page,
    await page.evaluate(
      (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
      uid,
    ),
  )
  await page.mouse.wheel(0, 100)
  await page.getByRole('button', { name: 'Got it' }).click()
  await page.reload()
  await waitForAppReady(page)
  const reloadedUID = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, reloadedUID)
  await moveToCanvasPoint(
    page,
    await page.evaluate(
      (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
      reloadedUID,
    ),
  )
  await page.mouse.wheel(0, 100)
  await expect(page.getByRole('button', { name: 'Got it' })).toHaveCount(0)
})

test('Switch back disables wheel rotation after reload', async ({ page }) => {
  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, uid)
  await moveToCanvasPoint(
    page,
    await page.evaluate(
      (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
      uid,
    ),
  )
  await page.mouse.wheel(0, 100)
  await page.getByRole('button', { name: 'Switch back' }).click()
  const rotationBeforeZoom = await page.evaluate(
    (id) =>
      window.__TEST__?.listPieces().find((piece) => piece.uid === id)?.rotation,
    uid,
  )
  const cameraBeforeZoom = await page.evaluate(() =>
    window.__TEST__?.cameraPose(),
  )
  await moveToCanvasPoint(
    page,
    await page.evaluate(
      (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
      uid,
    ),
  )
  await page.mouse.wheel(0, 100)
  await expect
    .poll(async () => page.evaluate(() => window.__TEST__?.cameraPose()))
    .not.toEqual(cameraBeforeZoom)
  expect(
    await page.evaluate(
      (id) =>
        window.__TEST__?.listPieces().find((piece) => piece.uid === id)
          ?.rotation,
      uid,
    ),
  ).toBe(rotationBeforeZoom)

  await page.reload()
  await waitForAppReady(page)

  const settings = await openSettingsTab(page, 'General')
  const wheelSetting = settings.getByRole('checkbox', {
    name: 'Scroll wheel rotates pieces',
  })
  await expect(wheelSetting).not.toBeChecked()
  await wheelSetting.check()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await page.reload()
  await waitForAppReady(page)
  const reloadedUID = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, reloadedUID)
  await moveToCanvasPoint(
    page,
    await page.evaluate(
      (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
      reloadedUID,
    ),
  )
  await page.mouse.wheel(0, 100)
  await expect(page.getByRole('button', { name: 'Switch back' })).toHaveCount(0)
})

test('wheel zooms when nothing is selected', async ({ page }) => {
  await page.goto(EMPTY_MAP_URL)
  await waitForAppReady(page)
  const before = await page.evaluate(() => window.__TEST__?.cameraPose())
  const point = await page.evaluate(
    () => window.__TEST__?.screenPosOfHex({ q: 1, r: 3, altitude: 0 }) ?? null,
  )
  await moveToCanvasPoint(page, point)
  await page.mouse.wheel(0, 100)
  await expect
    .poll(async () => page.evaluate(() => window.__TEST__?.cameraPose()))
    .not.toEqual(before)
})
