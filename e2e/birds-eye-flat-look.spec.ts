import {
  clickPiece,
  expect,
  findPieceUid,
  FIXTURE_URL,
  setPen,
  test,
  waitForAppReady,
} from './fixtures'
import { openSettingsTab } from './settings'

for (const viewport of [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'phone', width: 390, height: 844 },
]) {
  test(`Flat tiles look renders and persists on ${viewport.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    })
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)

    const uid = await findPieceUid(page, {
      inventoryID: 'g1',
      q: 0,
      r: 2,
    })
    let settings = await openSettingsTab(page, '3D View')
    await settings.getByRole('combobox', { name: 'Camera mode' }).click()
    await page.getByRole('option', { name: "Bird's eye" }).click()
    await settings.getByRole('combobox', { name: "Bird's eye look" }).click()
    await page.getByRole('option', { name: 'Flat tiles' }).click()
    await settings.getByRole('button', { name: 'Close settings' }).click()
    await waitForAppReady(page)

    const layers = () =>
      page.evaluate(() => window.__TEST__?.flatBirdsEyeLayers())
    await expect
      .poll(async () => {
        const result = await layers()
        return ['current', 'lower', 'ghost'].some((level) =>
          result?.[level as 'current' | 'lower' | 'ghost']?.pieceUIDs.includes(
            uid,
          ),
        )
      })
      .toBe(true)
    const renderedLayers = await layers()
    expect(
      ['current', 'lower', 'ghost'].some(
        (level) =>
          renderedLayers?.[level as 'current' | 'lower' | 'ghost']?.chunkCount,
      ),
    ).toBe(true)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().birdsEyeLook),
    ).toBe('flatTiles')

    await setPen(page, 'select', 0)
    await clickPiece(page, uid)
    await expect
      .poll(() =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toContain(uid)
    const originalRotation = await page.evaluate(
      (pieceUID) =>
        window.__TEST__?.listPieces().find((piece) => piece.uid === pieceUID)
          ?.rotation,
      uid,
    )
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
      .not.toBe(originalRotation)

    await expect
      .poll(() => page.evaluate(() => localStorage.getItem('settings')))
      .toContain('"birdsEyeLook":"flatTiles"')
    await page.reload()
    await waitForAppReady(page)
    const reloadedUID = await findPieceUid(page, {
      inventoryID: 'g1',
      q: 0,
      r: 2,
    })
    settings = await openSettingsTab(page, '3D View')
    await expect(
      settings.getByRole('combobox', { name: "Bird's eye look" }),
    ).toContainText('Flat tiles')
    await settings.getByRole('combobox', { name: 'Camera mode' }).click()
    await page.getByRole('option', { name: 'Free camera' }).click()
    await settings.getByRole('button', { name: 'Close settings' }).click()
    await waitForAppReady(page)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().cameraMode),
    ).toBe('free')
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().birdsEyeLook),
    ).toBe('flatTiles')
    expect((await layers())?.current).toBeNull()
    expect(
      await page.evaluate(
        (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
        reloadedUID,
      ),
    ).not.toBeNull()
  })
}

test('Flat tiles keep level visibility and prioritize the active level for picking', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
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
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: "Bird's eye" }).click()
  await settings.getByRole('combobox', { name: "Bird's eye look" }).click()
  await page.getByRole('option', { name: 'Flat tiles' }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)

  const layers = () =>
    page.evaluate(() => window.__TEST__?.flatBirdsEyeLayers())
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

  const viewSettings = await openSettingsTab(page, '3D View')
  await viewSettings
    .getByRole('checkbox', { name: 'Show higher levels (onion skin)' })
    .check()
  await viewSettings.getByRole('button', { name: 'Close settings' }).click()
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
})
