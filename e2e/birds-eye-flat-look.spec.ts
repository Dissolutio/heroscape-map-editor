import { PNG } from 'pngjs'
import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  clickHex,
  clickPiece,
  expect,
  findPieceUid,
  FIXTURE_URL,
  mapUrl,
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
    await page.getByRole('option', { name: 'Models' }).click()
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

    const viewingLevel = () =>
      page.evaluate(() => window.__TEST__?.snapshot().viewingLevel ?? 0)
    while ((await viewingLevel()) > 1) await page.keyboard.press('PageDown')
    while ((await viewingLevel()) < 1) await page.keyboard.press('PageUp')
    await expect.poll(viewingLevel).toBe(1)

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

test('Birds Eye Color Borders update Flat tiles without a reload', async ({
  page,
}) => {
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
  await page.mouse.move(0, 0)

  const canvas = page.locator('canvas').first()
  const capturePiece = async () => {
    const point = await page.evaluate(
      (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
      uid,
    )
    const bounds = await canvas.boundingBox()
    if (!point || !bounds) throw new Error('Flat tile is not on screen')
    const half = 42
    const image = PNG.sync.read(
      await page.screenshot({
        clip: {
          x: Math.round(bounds.x + point.x - half),
          y: Math.round(bounds.y + point.y - half),
          width: half * 2,
          height: half * 2,
        },
      }),
    )
    return image
  }
  const changedPixels = (first: PNG, second: PNG) => {
    let changed = 0
    for (let offset = 0; offset < first.data.length; offset += 4) {
      const difference =
        Math.abs(first.data[offset] - second.data[offset]) +
        Math.abs(first.data[offset + 1] - second.data[offset + 1]) +
        Math.abs(first.data[offset + 2] - second.data[offset + 2])
      if (difference > 24) changed += 1
    }
    return changed
  }

  const plainBorders = await capturePiece()
  settings = await openSettingsTab(page, '3D View')
  const colorBorders = settings.getByRole('checkbox', {
    name: 'Show Birds Eye Color Borders',
  })
  await expect(colorBorders).not.toBeChecked()
  await colorBorders.check()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
  await page.mouse.move(0, 0)
  await expect
    .poll(async () => changedPixels(plainBorders, await capturePiece()))
    .toBeGreaterThan(20)
  const coloredBorders = await capturePiece()

  settings = await openSettingsTab(page, '3D View')
  await settings
    .getByRole('checkbox', { name: 'Show Birds Eye Color Borders' })
    .uncheck()
  await expect(
    settings.getByRole('checkbox', { name: 'Show Birds Eye Color Borders' }),
  ).not.toBeChecked()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
  await page.mouse.move(0, 0)
  const restoredPlainBorders = await capturePiece()
  expect(changedPixels(coloredBorders, restoredPlainBorders)).toBeGreaterThan(
    20,
  )
})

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
  expect((await layers())?.lower?.materialOpacities).toContain(1)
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
  expect((await layers())?.ghost?.materialOpacities).toContain(0.3)

  await setPen(page, 'select', 0)
  await clickPiece(page, grass)
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toContain(grass)

  await clickHex(page, { q: 3, r: 3, altitude: 1 })
  await setPen(page, 's', 1)
  const pieceCount = await page.evaluate(
    () => window.__TEST__?.snapshot().pieceCount,
  )
  await clickPiece(page, grass)
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toContain(grass)
  expect(
    await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
  ).toBe(pieceCount)
})

test('Flat tiles draw readable, upright labels', async ({ page }) => {
  // Thorian's glyph shows a "T": its bar makes the upper half darker.
  await page.goto(mapUrl(FIXTURE_HEX_MAP, ['0~2~2~0~g1', '1~2~2~0~y22']))
  await waitForAppReady(page)
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: "Bird's eye" }).click()
  await settings.getByRole('combobox', { name: "Bird's eye look" }).click()
  await page.getByRole('option', { name: 'Flat tiles' }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
  await page.mouse.move(0, 0)
  // The glyph belongs to level 1; at level 2 it would be faded.
  await page.keyboard.press('PageDown')
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
    .toBe(1)

  const darkPixels = async () => {
    const hexPoint = (r: number) =>
      page.evaluate(
        (row) =>
          window.__TEST__?.screenPosOfHex({ q: 2, r: row, altitude: 1 }) ??
          null,
        r,
      )
    const center = await hexPoint(2)
    const next = await hexPoint(3)
    const bounds = await page.locator('canvas').first().boundingBox()
    if (!center || !next || !bounds) throw new Error('Glyph is not on screen')
    // Neighboring rows are 1.5 hex radii apart on screen.
    const radius = Math.abs(next.y - center.y) / 1.5
    const half = radius * 0.4
    const image = PNG.sync.read(
      await page.screenshot({
        clip: {
          x: bounds.x + center.x - half,
          y: bounds.y + center.y - half,
          width: half * 2,
          height: half * 2,
        },
      }),
    )
    const counts = { top: 0, bottom: 0, share: 0 }
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        const offset = (y * image.width + x) * 4
        const isDark = [0, 1, 2].every((i) => image.data[offset + i] < 80)
        if (isDark) counts[y < image.height / 2 ? 'top' : 'bottom'] += 1
      }
    }
    counts.share = (counts.top + counts.bottom) / (image.width * image.height)
    return counts
  }
  await expect
    .poll(async () => (await darkPixels()).share)
    .toBeGreaterThan(0.04)
  const { top, bottom } = await darkPixels()
  expect(top).toBeGreaterThan(bottom * 1.2)
})
