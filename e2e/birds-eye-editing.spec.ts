import {
  clickHex,
  clickPiece,
  expect,
  FIXTURE_URL,
  setPen,
  startDrag,
  test,
  waitForAppReady,
} from './fixtures'
import { openSettingsTab } from './settings'
import { Pieces } from '../src/types'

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

for (const look of ['Models', 'Flat tiles'] as const) {
  test(`exact placement, level moves and fixed-level dragging preserve undo (${look})`, async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await setBirdsEyeLook(page, look)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().cameraMode),
    ).toBe('birdsEye')

    await page.keyboard.press('PageUp')
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(3)
    const before = await page.evaluate(
      () => window.__TEST__?.listPieces().map((piece) => piece.uid) ?? [],
    )
    await setPen(page, 'g', 1)
    await clickHex(page, { q: 1, r: 2, altitude: 2 })
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
      .toBe(before.length + 1)
    const added = await page.evaluate(
      (previous) =>
        window.__TEST__
          ?.listPieces()
          .find((piece) => !previous.includes(piece.uid))?.uid,
      before,
    )
    if (!added) throw new Error('Placed piece not found')
    const readPiece = () =>
      page.evaluate(
        (uid) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === uid),
        added,
      )
    await expect.poll(async () => (await readPiece())?.altitude).toBe(2)

    await setPen(page, 'select', 0)
    await clickPiece(page, added)
    await page.keyboard.press('PageUp')
    await expect.poll(async () => (await readPiece())?.altitude).toBe(3)
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(4)
    await page.keyboard.press('PageDown')
    await expect.poll(async () => (await readPiece())?.altitude).toBe(2)
    const piecesBeforeDrag = await page.evaluate(() =>
      window.__TEST__?.listPieces(),
    )
    await startDrag(page, added, { q: 2, r: 2, altitude: 1 })
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().drag?.state))
      .toBe('dragging')
    expect(await page.evaluate(() => window.__TEST__?.listPieces())).toEqual(
      piecesBeforeDrag,
    )
    await page.mouse.up()
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual({ q: 2, r: 2, s: -4 })
    expect((await readPiece())?.altitude).toBe(2)
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().unsupportedPieceUIDs),
      )
      .toContain(added)

    await page.getByRole('button', { name: /^Undo \(/ }).click()
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual({ q: 1, r: 2, s: -3 })
    await page.getByRole('button', { name: /^Redo \(/ }).click()
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual({ q: 2, r: 2, s: -4 })
  })
}

for (const look of ['Models', 'Flat tiles'] as const) {
  test(`Bird’s-eye rotation turns selected pieces without a pivot hex (${look})`, async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await setBirdsEyeLook(page, look)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().cameraMode),
    ).toBe('birdsEye')

    const uid = await page.evaluate(
      () =>
        window.__TEST__
          ?.listPieces()
          .find((piece) => piece.inventoryID === 'g1')?.uid,
    )
    if (!uid) throw new Error('Fixture grass tile not found')
    await setPen(page, 'select', 0)
    await clickPiece(page, uid)
    const before = await page.evaluate(
      (pieceUID) =>
        window.__TEST__?.listPieces().find((piece) => piece.uid === pieceUID),
      uid,
    )
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().rotationPivot),
    ).toBeNull()
    await page.keyboard.press('q')
    await expect
      .poll(() =>
        page.evaluate(
          (pieceUID) =>
            window.__TEST__
              ?.listPieces()
              .find((piece) => piece.uid === pieceUID)?.rotation,
          uid,
        ),
      )
      .toBe(1)
    expect(
      await page.evaluate(
        (pieceUID) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === pieceUID)
            ?.pieceCoords,
        uid,
      ),
    ).toEqual(before?.pieceCoords)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().rotationPivot),
    ).toBeNull()
  })
}

test('Free camera retains smart placement', async ({ page }) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const before = await page.evaluate(
    () => window.__TEST__?.listPieces().map((piece) => piece.uid) ?? [],
  )
  await setPen(page, 'r', 1)
  await clickHex(page, { q: 0, r: 2, altitude: 1 })
  await expect
    .poll(() =>
      page.evaluate(
        (previous) =>
          window.__TEST__
            ?.listPieces()
            .find((piece) => !previous.includes(piece.uid))?.altitude,
        before,
      ),
    )
    .toBe(1)
})

for (const look of ['Models', 'Flat tiles'] as const) {
  test(`a fixed Void Marker refuses placement above the table (${look})`, async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await setBirdsEyeLook(page, look)
    const before = await page.evaluate(
      () => window.__TEST__?.snapshot().pieceCount,
    )
    await setPen(page, Pieces.voidMarker, 0)
    await clickHex(page, { q: 0, r: 2, altitude: 1 })
    // The label by the pointer can say the same thing, so name the snackbar
    await expect(
      page.locator('#notistack-snackbar').filter({
        hasText: 'This piece cannot be placed exactly on that level.',
      }),
    ).toBeVisible()
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBe(before)
  })
}
