import {
  clickHex,
  clickPiece,
  expect,
  findPieceUid,
  FIXTURE_URL,
  mapUrl,
  setPen,
  startDrag,
  test,
  waitForAppReady,
  viewFromAbove,
} from './fixtures'
import { FIXTURE_HEX_MAP } from './fixture-map'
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
    await clickHex(page, { q: 0, r: 2, altitude: 0 })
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
    const originalCoords = (await readPiece())?.pieceCoords
    expect(originalCoords).toEqual({ q: 0, r: 2, s: -2 })
    await expect.poll(async () => (await readPiece())?.altitude).toBe(2)

    await setPen(page, 'select', 0)
    await clickPiece(page, added)
    await page.keyboard.press('PageUp')
    await expect.poll(async () => (await readPiece())?.altitude).toBe(2)
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual(originalCoords)
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toContain(added)
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(4)
    await page.keyboard.press('PageDown')
    await expect.poll(async () => (await readPiece())?.altitude).toBe(2)
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual(originalCoords)
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(3)

    const altitudeControls = page.getByRole('group', {
      name: 'Move selected piece altitude',
    })
    await altitudeControls.getByRole('button', { name: '↑ Up' }).click()
    await expect.poll(async () => (await readPiece())?.altitude).toBe(3)
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual(originalCoords)
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(4)
    await altitudeControls.getByRole('button', { name: '↓ Down' }).click()
    await expect.poll(async () => (await readPiece())?.altitude).toBe(2)
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual(originalCoords)
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(3)

    await page.getByRole('button', { name: 'Level Up' }).click()
    await expect.poll(async () => (await readPiece())?.altitude).toBe(2)
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual(originalCoords)
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(4)
    await page.getByRole('button', { name: 'Level Down' }).click()
    await expect.poll(async () => (await readPiece())?.altitude).toBe(2)
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual(originalCoords)
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(3)

    await page.getByRole('button', { name: 'View level 4' }).click()
    await expect.poll(async () => (await readPiece())?.altitude).toBe(2)
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual(originalCoords)
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(4)
    const levelInput = page.locator('input[type="number"]')
    await levelInput.fill('3')
    await levelInput.press('Enter')
    await expect.poll(async () => (await readPiece())?.altitude).toBe(2)
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual(originalCoords)
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(3)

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
      .toEqual(originalCoords)
    await page.getByRole('button', { name: /^Redo \(/ }).click()
    await expect
      .poll(async () => (await readPiece())?.pieceCoords)
      .toEqual({ q: 2, r: 2, s: -4 })
  })
}

const viewedLevelMaps = [
  { name: 'fixed', map: FIXTURE_HEX_MAP },
  {
    name: 'infinite',
    map: {
      ...FIXTURE_HEX_MAP,
      id: 'e2e-birds-eye-infinite',
      shape: 'infinite',
    },
  },
] as const

for (const mapType of viewedLevelMaps) {
  for (const look of ['Models', 'Flat tiles'] as const) {
    test(`only the viewed Bird’s-eye level can be touched (${mapType.name}, ${look})`, async ({
      page,
    }) => {
      await page.goto(
        mapUrl(mapType.map, [
          '0~0~2~0~r1',
          '0~2~2~0~g1',
          '1~2~2~0~r1',
          '0~4~2~0~g1',
          '1~4~2~0~g1',
          '2~4~2~0~r1',
        ]),
      )
      await waitForAppReady(page)
      await viewFromAbove(page)
      await setBirdsEyeLook(page, look)
      const settings = await openSettingsTab(page, '3D View')
      await settings
        .getByRole('checkbox', { name: 'Show higher levels (onion skin)' })
        .check()
      await settings.getByRole('button', { name: 'Close settings' }).click()

      const levelInput = page.locator('input[type="number"]')
      await levelInput.fill('2')
      await levelInput.press('Enter')
      await expect
        .poll(() =>
          page.evaluate(() => window.__TEST__?.snapshot().viewingLevel),
        )
        .toBe(2)

      const lower = await findPieceUid(page, {
        inventoryID: 'r1',
        q: 0,
        r: 2,
      })
      const current = await findPieceUid(page, {
        inventoryID: 'r1',
        q: 2,
        r: 2,
        altitude: 1,
      })
      const higher = await findPieceUid(page, {
        inventoryID: 'r1',
        q: 4,
        r: 2,
        altitude: 2,
      })
      const canvas = page.locator('canvas').first()
      const hoverPiece = async (uid: string) => {
        const point = await page.evaluate(
          (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
          uid,
        )
        if (!point) throw new Error('Piece is not on screen')
        await canvas.hover({ position: point })
      }
      const expectNotHovered = async (uid: string) => {
        await expect
          .poll(() =>
            page.evaluate(() => window.__TEST__?.snapshot().hoveredPieceID),
          )
          .not.toBe(uid)
      }

      await setPen(page, 'select', 0)
      await hoverPiece(lower)
      await expectNotHovered(lower)
      await clickPiece(page, lower)
      expect(
        await page.evaluate(
          (uid) =>
            window.__TEST__?.snapshot().selectedPieceIDs.includes(uid) ?? false,
          lower,
        ),
      ).toBe(false)
      await hoverPiece(higher)
      await expectNotHovered(higher)
      await clickPiece(page, higher)
      expect(
        await page.evaluate(
          (uid) =>
            window.__TEST__?.snapshot().selectedPieceIDs.includes(uid) ?? false,
          higher,
        ),
      ).toBe(false)

      await setPen(page, 's', 1)
      const countBefore = await page.evaluate(
        () => window.__TEST__?.snapshot().pieceCount,
      )
      await clickPiece(page, current)
      await expect
        .poll(() =>
          page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
        )
        .toContain(current)
      expect(
        await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
      ).toBe(countBefore)

      await clickHex(page, { q: 0, r: 2, altitude: 1 })
      await expect
        .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
        .toBe((countBefore ?? 0) + 1)
      expect(
        await page.evaluate(
          () =>
            window.__TEST__
              ?.listPieces()
              .find(
                (piece) =>
                  piece.inventoryID === 's1' &&
                  piece.pieceCoords.q === 0 &&
                  piece.pieceCoords.r === 2,
              )?.altitude,
        ),
      ).toBe(1)

      await setPen(page, 'select', 0)
      await clickPiece(page, current)
      await expect
        .poll(() =>
          page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
        )
        .toContain(current)
      await clickHex(page, { q: 2, r: 0, altitude: 1 })
      await expect
        .poll(() =>
          page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
        )
        .toEqual([])
    })
  }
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
    const levelInput = page.locator('input[type="number"]')
    await levelInput.fill('1')
    await levelInput.press('Enter')
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(1)

    const uid = await page.evaluate(
      () =>
        window.__TEST__
          ?.listPieces()
          .find((piece) => piece.inventoryID === 'g1')?.uid,
    )
    if (!uid) throw new Error('Fixture grass tile not found')
    await setPen(page, 'select', 0)
    await clickPiece(page, uid)
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toContain(uid)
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
