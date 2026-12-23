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
import { FIXTURE_HEX_MAP } from './fixture-map'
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
    await page.getByRole('option', { name: "Bird's eye" }).click()
    await settings.getByRole('combobox', { name: "Bird's eye look" }).click()
    await page.getByRole('option', { name: 'Models' }).click()
    await settings.getByRole('button', { name: 'Close settings' }).click()
    await waitForAppReady(page)

    const layers = () => page.evaluate(() => window.__TEST__?.birdsEyeLayers())
    await expect
      .poll(async () => (await layers())?.current?.pieceUIDs)
      .toContain(rock)
    expect((await layers())?.lower?.pieceUIDs).toContain(grass)
    expect((await layers())?.lower?.materialOpacities).toContain(1)
    expect((await layers())?.lower?.pieceOpacities[grass]).toBe(0.45)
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
    expect((await layers())?.ghost?.materialOpacities).toContain(0.3)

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

for (const look of ['Models', 'Flat tiles'] as const) {
  test(`Bird's eye ghost opacity fades with distance (${look})`, async ({
    page,
  }) => {
    await page.goto(
      mapUrl(FIXTURE_HEX_MAP, ['0~0~2~0~g1', '1~2~2~0~g1', '3~4~2~0~g1']),
    )
    await waitForAppReady(page)
    let settings = await openSettingsTab(page, '3D View')
    await settings.getByRole('combobox', { name: 'Camera mode' }).click()
    await page.getByRole('option', { name: "Bird's eye" }).click()
    if (look === 'Flat tiles') {
      await settings.getByRole('combobox', { name: "Bird's eye look" }).click()
      await page.getByRole('option', { name: 'Flat tiles' }).click()
    }
    await settings.getByRole('button', { name: 'Close settings' }).click()
    await waitForAppReady(page)

    await page.locator('input[type="number"]').fill('0')
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(0)
    settings = await openSettingsTab(page, '3D View')
    await settings
      .getByRole('checkbox', { name: 'Show higher levels (onion skin)' })
      .check()
    await settings.getByRole('button', { name: 'Close settings' }).click()

    const near = await findPieceUid(page, {
      inventoryID: 'g1',
      q: 2,
      r: 2,
    })
    const far = await findPieceUid(page, {
      inventoryID: 'g1',
      q: 4,
      r: 2,
    })
    const layers = () => page.evaluate(() => window.__TEST__?.birdsEyeLayers())
    await expect
      .poll(async () => (await layers())?.ghost?.pieceUIDs)
      .toEqual(expect.arrayContaining([near, far]))
    const opacities = (await layers())?.ghost?.pieceOpacities
    expect(opacities?.[near]).toBeGreaterThan(opacities?.[far] ?? 1)

    await setPen(page, 'select', 0)
    await clickPiece(page, far)
    expect(
      await page.evaluate(
        (uid) => window.__TEST__?.snapshot().selectedPieceIDs.includes(uid),
        far,
      ),
    ).toBe(false)
  })
}

test('onion skin draws each objective marker once, at its own distance', async ({
  page,
}) => {
  const marker = (uid: string, q: number, altitude: number) => ({
    uid,
    anchor: { q, r: 2, s: -q - 2, altitude },
    size: 1,
    rotation: 0,
    style: 'black',
    content: { kind: 'number', value: q },
  })
  await page.goto(
    mapUrl(
      {
        ...FIXTURE_HEX_MAP,
        id: 'onion-markers',
        width: 10,
        length: 8,
        objectiveMarkers: [marker('near', 2, 2), marker('far', 4, 4)],
      },
      [0, 1, 2, 3].flatMap((level) => [
        ...(level < 2 ? [`${level}~2~2~0~g1`] : []),
        `${level}~4~2~0~g1`,
      ]),
    ),
  )
  await waitForAppReady(page)
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: "Bird's eye" }).click()
  await settings
    .getByRole('checkbox', { name: 'Show higher levels (onion skin)' })
    .check()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
  const level = () =>
    page.evaluate(() => window.__TEST__?.snapshot().viewingLevel)
  while (((await level()) ?? 0) > 1) await page.keyboard.press('PageDown')

  await expect
    .poll(async () => {
      const layers = await page.evaluate(() =>
        window.__TEST__?.birdsEyeLayers(),
      )
      return layers?.ghost?.objectiveMarkerUIDs.sort()
    })
    .toEqual(['far', 'near'])
})
