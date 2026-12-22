import {
  clickHex,
  clickPiece,
  expect,
  findPieceUid,
  FIXTURE_URL,
  setPen,
  test,
  waitForAppReady,
} from './fixtures'
import { openSettingsTab } from './settings'

for (const renderer of ['legacy', 'per-hex'] as const) {
  test(`Bird's eye level visibility and picking (${renderer})`, async ({
    page,
  }) => {
    await page.emulateMedia({
      colorScheme: renderer === 'legacy' ? 'light' : 'dark',
    })
    await page.goto(
      renderer === 'per-hex' ? `${FIXTURE_URL}&perHexLand=1` : FIXTURE_URL,
    )
    await waitForAppReady(page)
    const grass = await findPieceUid(page, {
      inventoryID: 'g1',
      q: 1,
      r: 2,
    })
    const rock = await findPieceUid(page, {
      inventoryID: 'r1',
      q: 1,
      r: 2,
    })
    let settings = await openSettingsTab(page, '3D View')
    await settings.getByRole('combobox', { name: 'Camera mode' }).click()
    await page.getByRole('option', { name: "Bird's eye (Models)" }).click()
    await settings.getByRole('button', { name: 'Close settings' }).click()
    await waitForAppReady(page)

    const layers = () => page.evaluate(() => window.__TEST__?.birdsEyeLayers())
    await expect
      .poll(async () => (await layers())?.current?.pieceUIDs)
      .toContain(rock)
    expect((await layers())?.lower?.pieceUIDs).toContain(grass)
    expect((await layers())?.lower?.materialOpacities).toContain(0.45)
    expect((await layers())?.ghost).toBeNull()

    await page.keyboard.press('PageDown')
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(1)
    await expect
      .poll(async () => (await layers())?.current?.pieceUIDs)
      .toContain(grass)
    expect((await layers())?.ghost).toBeNull()

    settings = await openSettingsTab(page, '3D View')
    await settings
      .getByRole('checkbox', { name: 'Show higher levels (onion skin)' })
      .check()
    await settings.getByRole('button', { name: 'Close settings' }).click()
    await expect
      .poll(async () => (await layers())?.ghost?.pieceUIDs)
      .toContain(rock)
    expect((await layers())?.ghost?.materialOpacities).toContain(0.2)

    await setPen(page, 'select', 0)
    await clickPiece(page, grass)
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toContain(grass)
    const point = await page.evaluate(
      (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
      grass,
    )
    const canvas = await page.locator('canvas').first().boundingBox()
    if (!point || !canvas) throw new Error('Active piece is not on screen')
    await page.mouse.click(canvas.x + point.x, canvas.y + point.y, {
      button: 'right',
    })
    await expect(
      page.getByRole('menu', { name: 'Piece selection actions' }),
    ).toBeVisible()
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toEqual([grass])
    await page.keyboard.press('Escape')
    await setPen(page, 's', 1)
    const before = await page.evaluate(
      () => window.__TEST__?.listPieces().map((piece) => piece.uid) ?? [],
    )
    await clickHex(page, { q: 1, r: 2, altitude: 1 })
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
      .toBe(before.length + 1)
    const placed = await page.evaluate(
      (old) =>
        window.__TEST__?.listPieces().find((piece) => !old.includes(piece.uid)),
      before,
    )
    expect(placed).toMatchObject({ inventoryID: 's1', altitude: 0 })
    await page.getByRole('button', { name: /^Undo \(/ }).click()
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
      .toBe(before.length)

    settings = await openSettingsTab(page, '3D View')
    await settings
      .getByRole('checkbox', { name: 'Show higher levels (onion skin)' })
      .uncheck()
    await settings.getByRole('combobox', { name: 'Camera mode' }).click()
    await page.getByRole('option', { name: 'Free camera' }).click()
    await settings.getByRole('button', { name: 'Close settings' }).click()
    await expect.poll(async () => (await layers())?.current).toBeNull()
  })
}
