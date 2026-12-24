import { edgeIdFromHex } from '../src/data/hexGrid/edgesAndNodes'
import { buildDock, closeBuildPicker, pickPieceByName } from './build-tools'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import {
  clickHex,
  clickPiece,
  clickShipDeck,
  expect,
  findPieceUid,
  hoverHex,
  hoverShipDeck,
  mapUrl,
  setPen,
  test,
  waitForAppReady,
  viewFromAbove,
} from './fixtures'

const SHIP_LADDER_MAP = { ...FIXTURE_HEX_MAP, width: 8, length: 8 }
const SHIP_LADDER_PIECES = [
  '0~0~2~0~g1',
  '0~1~2~0~g1',
  '0~2~2~0~g1',
  '0~0~1~0~g1',
  '1~0~1~0~g1',
]

test('a Cannon pen preview is visible on the bare table when placement is valid', async ({
  page,
}) => {
  await page.goto(mapUrl(FIXTURE_HEX_MAP, []))
  await waitForAppReady(page)
  await setPen(page, 'sl', 4)
  await hoverHex(page, { q: 0, r: 0, altitude: 0 })

  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().placementPreview?.status),
    )
    .toBe('ok')
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__TEST__
          ?.listMountedPieceGhosts()
          .some(
            (ghost) =>
              ghost.kind === 'pen' &&
              ghost.inventoryID === 'cn' &&
              ghost.meshCount > 0,
          ),
      ),
    )
    .toBe(true)
})

test('an attached-piece preview shows its support reason until land holds it', async ({
  page,
}) => {
  await page.goto(mapUrl(SHIP_LADDER_MAP, []))
  await waitForAppReady(page)
  await setPen(page, 'g', 1)
  await hoverHex(page, { q: 2, r: 3, altitude: 0 })
  await expect(page.getByTestId('placement-preview-reason')).toHaveCount(0)

  await setPen(page, 'ld', 0)
  await expect(page.getByTestId('placement-preview-reason')).toHaveText(
    'Unsupported: No land beside the ladder to hold it',
  )
  const reason = page.getByTestId('placement-preview-reason')
  await expect(reason).toHaveCSS('pointer-events', 'none')
  // The wrapper around the label must not take the pointer either.
  await expect(reason.locator('..')).toHaveCSS('pointer-events', 'none')
  const labelBounds = await reason.boundingBox()
  const canvasBounds = await page.locator('canvas').first().boundingBox()
  if (!labelBounds || !canvasBounds) throw new Error('Preview label is missing')
  expect(labelBounds.x).toBeGreaterThanOrEqual(canvasBounds.x)
  expect(labelBounds.y).toBeGreaterThanOrEqual(canvasBounds.y)
  expect(labelBounds.x + labelBounds.width).toBeLessThanOrEqual(
    canvasBounds.x + canvasBounds.width,
  )
  expect(labelBounds.y + labelBounds.height).toBeLessThanOrEqual(
    canvasBounds.y + canvasBounds.height,
  )

  await setPen(page, 'g', 1)
  await clickHex(page, { q: 3, r: 3, altitude: 0 })
  await setPen(page, 'ld', 0)
  await hoverHex(page, { q: 2, r: 3, altitude: 0 })
  await expect
    .poll(async () =>
      page.evaluate(
        () => window.__TEST__?.snapshot().placementPreview?.unsupported,
      ),
    )
    .toBe(false)
  await expect(page.getByTestId('placement-preview-reason')).toHaveCount(0)

  await page.goto(mapUrl({ ...SHIP_LADDER_MAP, width: 6, length: 6 }, []))
  await waitForAppReady(page)
  await setPen(page, 'g', 2, 3)
  const pieceCountBefore = await page.evaluate(
    () => window.__TEST__?.snapshot().pieceCount,
  )
  await hoverHex(page, { q: 0, r: 0, altitude: 0 })
  await expect(page.getByTestId('placement-preview-reason')).toHaveText(
    'That piece would hang off the edge of the map.',
  )
  await clickHex(page, { q: 0, r: 0, altitude: 0 })
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'That piece would hang off the edge of the map.' }),
  ).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
    .toBe(pieceCountBefore)
})

test('a Ship Wall with no land beside it previews amber (unsupported)', async ({
  page,
}) => {
  await page.goto(mapUrl(SHIP_LADDER_MAP, []))
  await waitForAppReady(page)
  await setPen(page, 'sl', 1)
  await page.mouse.move(0, 0)
  // 4 hexes long: hover far enough west on the 8-wide map for the wall to fit
  await hoverHex(page, { q: 2, r: 3, altitude: 0 })
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().placementPreview?.unsupported === true,
  )
  const preview = await page.evaluate(
    () => window.__TEST__?.snapshot().placementPreview,
  )
  expect(preview).toMatchObject({ status: 'ok', unsupported: true })
  expect(preview?.reason).toContain(
    'Ship Wall: 4 of 4 interlocks not connected to solid land',
  )
})

// A Ship Wall on the table at (4,3), turned so its notch hexes, (3,4) and
// (2,4), face the camera. Its deck is level 7 over them: land placed at
// altitude 6.
const SHIP_DECK_PIECES = ['0~4~3~3~sl']

test('a land pen on a Ship Wall deck previews ok and places the tile at level 7', async ({
  page,
}) => {
  await page.goto(mapUrl(SHIP_LADDER_MAP, SHIP_DECK_PIECES))
  await waitForAppReady(page)
  const wallUID = await findPieceUid(page, { inventoryID: 'sl', q: 4, r: 3 })
  await setPen(page, 'g', 1)
  await page.mouse.move(0, 0)
  await hoverShipDeck(page, wallUID, 'forward')
  // the deck holds the tile up: the normal preview, no amber
  await page.waitForFunction(() => {
    const preview = window.__TEST__?.snapshot().placementPreview
    return preview?.status === 'ok' && preview.unsupported === false
  })
  const preview = await page.evaluate(
    () => window.__TEST__?.snapshot().placementPreview,
  )
  expect(preview).toMatchObject({
    status: 'ok',
    unsupported: false,
    reason: null,
    footprintCount: 1,
  })

  await clickShipDeck(page, wallUID, 'forward')
  await page.waitForFunction(() =>
    window.__TEST__
      ?.listPieces()
      .some((piece) => piece.inventoryID === 'g1' && piece.altitude === 6),
  )
  const tile = await page.evaluate(() =>
    window.__TEST__?.listPieces().find((piece) => piece.inventoryID === 'g1'),
  )
  expect(tile).toMatchObject({
    pieceCoords: { q: 3, r: 4 },
    altitude: 6,
  })
})

test('a solid land pen previews ok over a free hex', async ({ page }) => {
  await setPen(page, 'g', 1)
  await hoverHex(page, { q: 0, r: 0, altitude: 0 })

  await page.waitForFunction(
    () => window.__TEST__?.snapshot().placementPreview?.status === 'ok',
  )
  const snapshot = await page.evaluate(() => window.__TEST__?.snapshot())
  expect(snapshot?.placementPreview).toMatchObject({
    status: 'ok',
    reason: null,
    footprintCount: 1,
  })
})

test('a wall walk previews on and places on all three castle arch top hexes', async ({
  page,
}) => {
  const arch = { q: 1, r: 3 }
  const archTopAltitude = 11
  await page.goto(
    mapUrl(FIXTURE_HEX_MAP, [
      '0~1~3~0~g1',
      '0~2~3~0~g1',
      '0~3~3~0~g1',
      '1~1~3~0~ca',
    ]),
  )
  await waitForAppReady(page)
  await setPen(page, 'cg', 1)
  await page.mouse.move(0, 0)

  for (let offset = 0; offset < 3; offset++) {
    const coords = { q: arch.q + offset, r: arch.r }
    await hoverHex(page, { ...coords, altitude: archTopAltitude })
    await expect
      .poll(async () =>
        page.evaluate(
          ({ q, r, altitude }) => {
            const snapshot = window.__TEST__?.snapshot()
            return (
              snapshot?.placementPreview?.status === 'ok' &&
              snapshot.placementGhosts.some(
                (ghost) =>
                  ghost.pieceID === 'cg1' &&
                  ghost.coords.q === q &&
                  ghost.coords.r === r &&
                  ghost.altitude === altitude,
              )
            )
          },
          { ...coords, altitude: archTopAltitude },
        ),
      )
      .toBe(true)
    const preview = await page.evaluate(
      () => window.__TEST__?.snapshot().placementPreview,
    )
    expect(preview).toMatchObject({
      status: 'ok',
      reason: null,
      footprintCount: 1,
      altitude: 11,
    })
  }

  await clickHex(page, {
    q: arch.q,
    r: arch.r,
    altitude: archTopAltitude,
  })
  await expect
    .poll(async () =>
      page.evaluate(
        ({ q, r }) =>
          window.__TEST__
            ?.listPieces()
            .some(
              (piece) =>
                piece.inventoryID === 'cg1' &&
                piece.pieceCoords.q === q &&
                piece.pieceCoords.r === r &&
                piece.altitude === 11,
            ),
        arch,
      ),
    )
    .toBe(true)
})

test('Evergreen Tree hotkeys select each numbered variant', async ({
  page,
}) => {
  await page.goto(mapUrl(FIXTURE_HEX_MAP, []))
  await waitForAppReady(page)
  await setPen(page, 'tr10', 1)
  await hoverHex(page, { q: 2, r: 2, altitude: 0 })

  for (const [key, pieceID, footprintCount] of [
    ['1', 'tr10', 1],
    ['2', 'tr11', 1],
    ['3', 'tr12', 1],
    ['4', 'tr15', 4],
  ] as const) {
    await page.keyboard.press(key)
    await page.waitForFunction(
      ({ id, count }) => {
        const snapshot = window.__TEST__?.snapshot()
        return (
          snapshot?.penPieceID === id &&
          snapshot.placementPreview?.footprintCount === count
        )
      },
      { id: pieceID, count: footprintCount },
    )
    const snapshot = await page.evaluate(() => window.__TEST__?.snapshot())
    expect(snapshot?.penPieceID).toBe(pieceID)
  }
})

test('Ship hotkeys preview all variants and place a rope ladder on a wall', async ({
  page,
}) => {
  await page.goto(mapUrl(SHIP_LADDER_MAP, SHIP_LADDER_PIECES))
  await waitForAppReady(page)
  await setPen(page, 'sl', 1)
  await hoverHex(page, { q: 4, r: 3, altitude: 0 })

  await page.keyboard.press('2')
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().penPieceID === 'sb',
  )
  const penMode = buildDock(page).getByRole('button', { name: 'Build picker' })
  await expect(penMode).toContainText('Ship Bow')
  await pickPieceByName(page, 'Ship Wall')
  await closeBuildPicker(page)
  await page.waitForFunction(() => {
    const snapshot = window.__TEST__?.snapshot()
    return snapshot?.penMode === 'sl' && snapshot.penPieceID === 'sl'
  })
  await expect(penMode).toContainText('Ship Wall')
  await page.mouse.move(0, 0)
  // The Ship Wall is 4 hexes long (knub included), so hover far enough west
  // on this 8-wide map for the whole wall to fit.
  await hoverHex(page, { q: 2, r: 3, altitude: 0 })
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().placementPreview !== null,
  )
  const selectedWallPreview = await page.evaluate(() =>
    window.__TEST__?.snapshot(),
  )
  expect(selectedWallPreview?.placementPreview).not.toBeNull()

  for (const [key, pieceID] of [
    ['1', 'sl'],
    ['2', 'sb'],
    ['3', 'rl'],
    ['4', 'cn'],
  ] as const) {
    await page.keyboard.press(key)
    await page.waitForFunction(
      (id) => window.__TEST__?.snapshot().penPieceID === id,
      pieceID,
    )
    const snapshot = await page.evaluate(() => window.__TEST__?.snapshot())
    expect(snapshot?.penPieceID).toBe(pieceID)
  }

  await setPen(page, 'sl', 1, 0)
  await hoverHex(page, { q: 0, r: 2, altitude: 1 })
  await page.mouse.move(0, 0)
  await clickHex(page, { q: 0, r: 2, altitude: 1 })
  await page.waitForFunction(() =>
    window.__TEST__?.listPieces().some((piece) => piece.inventoryID === 'sl'),
  )

  const wallUID = await findPieceUid(page, {
    inventoryID: 'sl',
    q: 0,
    r: 2,
  })
  const wall = await page.evaluate(
    (uid) => window.__TEST__?.listPieces().find((piece) => piece.uid === uid),
    wallUID,
  )
  if (!wall) throw new Error('Ship wall was not placed')

  await setPen(page, 'sl', 3, 1)
  await hoverHex(page, { q: 0, r: 1, altitude: 2 })
  await page.waitForFunction(
    () =>
      window.__TEST__?.snapshot().penPieceID === 'rl' &&
      window.__TEST__?.snapshot().placementPreview,
  )
  await page.mouse.move(0, 0)
  await clickHex(page, { q: 0, r: 1, altitude: 2 })

  await page.waitForFunction(() =>
    window.__TEST__?.listPieces().some((piece) => piece.inventoryID === 'rl'),
  )
  const ladder = await page.evaluate(() =>
    window.__TEST__?.listPieces().find((piece) => piece.inventoryID === 'rl'),
  )
  if (!ladder) throw new Error('Rope ladder was not placed')
  expect(ladder).toMatchObject({
    inventoryID: 'rl',
    pieceCoords: { q: 0, r: 1, s: -1 },
    altitude: 1,
    rotation: 1,
  })
  expect(edgeIdFromHex(ladder.pieceCoords, ladder.rotation)).toBe(
    edgeIdFromHex(wall.pieceCoords, (ladder.rotation + 3) % 6),
  )
})

test('a Laur add-on previews and places on empty and land hexes', async ({
  page,
}) => {
  await setPen(page, 'lws', 0)
  await hoverHex(page, { q: 0, r: 0, altitude: 0 })
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().placementPreview?.status === 'ok',
  )
  const emptyPreview = await page.evaluate(
    () => window.__TEST__?.snapshot().placementPreview,
  )
  expect(emptyPreview).toMatchObject({
    status: 'ok',
    unsupported: true,
  })
  await clickHex(page, { q: 0, r: 0, altitude: 0 })
  await page.waitForFunction(
    () =>
      window.__TEST__?.snapshot().pieceCount === 6 &&
      window.__TEST__
        ?.listPieces()
        .some(
          (piece) =>
            piece.inventoryID === 'lws' &&
            piece.pieceCoords.q === 0 &&
            piece.pieceCoords.r === 0 &&
            piece.altitude === 0,
        ),
  )
  await page.waitForFunction(
    () =>
      window.__TEST__?.snapshot().placementPreview?.status === 'blocked' &&
      window.__TEST__
        ?.snapshot()
        .placementPreview?.reason?.includes('duplicatePiece'),
  )
  const duplicatePreview = await page.evaluate(
    () => window.__TEST__?.snapshot().placementPreview,
  )
  expect(duplicatePreview).toMatchObject({
    status: 'blocked',
    reason: expect.stringContaining('duplicatePiece'),
  })
  await setPen(page, 'lws2', 0)
  await page.waitForFunction(
    () =>
      window.__TEST__?.snapshot().placementPreview?.status === 'conflict' &&
      window.__TEST__?.snapshot().placementPreview?.unsupported === true,
  )
  const conflictedPreview = await page.evaluate(
    () => window.__TEST__?.snapshot().placementPreview,
  )
  expect(conflictedPreview).toMatchObject({
    status: 'conflict',
    unsupported: true,
  })

  await setPen(page, 'lws', 0)
  await hoverHex(page, { q: 0, r: 2, altitude: 1 })
  await page.waitForFunction(
    () =>
      window.__TEST__?.snapshot().placementPreview?.status === 'ok' &&
      window.__TEST__?.snapshot().placementPreview?.unsupported === true,
  )
  const landPreview = await page.evaluate(
    () => window.__TEST__?.snapshot().placementPreview,
  )
  expect(landPreview).toMatchObject({
    status: 'ok',
    unsupported: true,
  })
  await clickHex(page, { q: 0, r: 2, altitude: 1 })
  await page.waitForFunction(
    () =>
      window.__TEST__?.snapshot().pieceCount === 7 &&
      window.__TEST__
        ?.listPieces()
        .some(
          (piece) =>
            piece.inventoryID === 'lws' &&
            piece.pieceCoords.q === 0 &&
            piece.pieceCoords.r === 2 &&
            piece.altitude === 1,
        ),
  )
})

test('a stackable Laur wall places eight levels above the wall it hits', async ({
  page,
}) => {
  await page.goto(
    mapUrl(FIXTURE_HEX_MAP, [...FIXTURE_PIECE_IDS, '1~0~2~0~lws2']),
  )
  await waitForAppReady(page)
  const lowerUID = await findPieceUid(page, {
    inventoryID: 'lws2',
    q: 0,
    r: 2,
    altitude: 1,
  })
  await setPen(page, 'lws', 5, 0)
  await clickPiece(page, lowerUID)
  await page.waitForFunction(() => window.__TEST__?.snapshot().pieceCount === 7)
  const wallPieces = await page.evaluate(() =>
    window.__TEST__
      ?.listPieces()
      .filter(
        (piece) =>
          piece.inventoryID === 'lws2' &&
          piece.pieceCoords.q === 0 &&
          piece.pieceCoords.r === 2,
      ),
  )
  expect(wallPieces?.map((piece) => piece.altitude).sort()).toEqual([1, 9])
})

test('a stackable square pillar preview and placement use the +8 step', async ({
  page,
}) => {
  await page.goto(
    mapUrl(FIXTURE_HEX_MAP, [...FIXTURE_PIECE_IDS, '1~0~2~0~lwp2']),
  )
  await waitForAppReady(page)
  const lowerUID = await findPieceUid(page, {
    inventoryID: 'lwp2',
    q: 0,
    r: 2,
    altitude: 1,
  })
  await setPen(page, 'lwp2', 0, 0)
  const point = await page.evaluate(
    (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
    lowerUID,
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!point || !canvas) throw new Error('Stacked pillar is not on screen')
  await page.mouse.move(canvas.x + point.x, canvas.y + point.y)
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().placementPreview?.altitude === 9,
  )
  await clickPiece(page, lowerUID)
  await page.waitForFunction(() => window.__TEST__?.snapshot().pieceCount === 7)
  const pillars = await page.evaluate(() =>
    window.__TEST__
      ?.listPieces()
      .filter(
        (piece) =>
          piece.inventoryID === 'lwp2' &&
          piece.pieceCoords.q === 0 &&
          piece.pieceCoords.r === 2,
      ),
  )
  expect(pillars?.map((piece) => piece.altitude).sort()).toEqual([1, 9])
})

test('Laur add-on previews snap to square and triangle pillar ports', async ({
  page,
}) => {
  await page.goto(
    mapUrl(FIXTURE_HEX_MAP, [
      ...FIXTURE_PIECE_IDS,
      '1~0~2~0~lwp',
      '0~3~2~0~g1',
      '1~3~2~0.5~lwt',
    ]),
  )
  await waitForAppReady(page)
  await viewFromAbove(page)

  await setPen(page, 'lwl', 0, 0.5)
  await hoverHex(page, { q: 0, r: 2, altitude: 14 })
  await page.waitForFunction(() => {
    const rotation = window.__TEST__?.snapshot().placementPreview?.rotation
    return rotation === 1.5 || rotation === 4.5
  })
  const squareRotation = await page.evaluate(
    () => window.__TEST__?.snapshot().placementPreview?.rotation,
  )
  expect([1.5, 4.5]).toContain(squareRotation)

  await setPen(page, 'lwl', 0, 1.5)
  await hoverHex(page, { q: 3, r: 2, altitude: 14 })
  await page.waitForFunction(() => {
    const rotation = window.__TEST__?.snapshot().placementPreview?.rotation
    return rotation === 0.5 || rotation === 2.5 || rotation === 4.5
  })
  const trianglePreview = await page.evaluate(
    () => window.__TEST__?.snapshot().placementPreview,
  )
  expect([0.5, 2.5, 4.5]).toContain(trianglePreview?.rotation)
  expect(trianglePreview?.rotation).not.toBe(1.5)
})

// A grass floor and one Fortified Wall at (4,4). Another Fortified Wall one
// hex SE shares three of its template hexes but none of its edges or nodes
// (see src/data/hexGrid/pieceFootprints.ts).
const WALL_MAP = { ...FIXTURE_HEX_MAP, width: 10, length: 10 }
const WALL_PIECES = [
  ...Array.from({ length: 10 * 10 }, (_, index) => {
    const r = Math.floor(index / 10)
    const q = (index % 10) - Math.floor(r / 2)
    return `0~${q}~${r}~0~g1`
  }),
  '1~4~4~0~fw',
]

test('a Fortified Wall beside another, on different edges, previews ok', async ({
  page,
}) => {
  await page.goto(mapUrl(WALL_MAP, WALL_PIECES))
  await waitForAppReady(page)
  // size 0: the Fortified Wall has no size variants
  await setPen(page, 'fw', 0, 0)
  await page.mouse.move(0, 0)
  await hoverHex(page, { q: 4, r: 5, altitude: 1 })
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().placementPreview?.status !== undefined,
  )
  const preview = await page.evaluate(
    () => window.__TEST__?.snapshot().placementPreview,
  )
  expect(preview).toMatchObject({ status: 'ok', altitude: 1, rotation: 0 })
})
