import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import {
  clickHex,
  clickObjectiveMarker,
  clickPiece,
  expect,
  findPieceUid,
  mapUrl,
  OBJECTIVE_MARKERS_FIXTURE_HEX_MAP,
  OBJECTIVE_MARKERS_FIXTURE_PIECE_IDS,
  setPen,
  test,
  waitForAppReady,
} from './fixtures'

const URL = mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS)
const CASTLE_WALL_URL = mapUrl(
  { ...FIXTURE_HEX_MAP, id: 'e2e-castle-hover', name: 'E2E Castle Hover' },
  ['0~1~2~0~cbc', '1~1~2~0~cwc', '0~2~2~0~cbc', '1~2~2~0~cwc'],
)
const snapshot = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__TEST__?.snapshot())

test('a plain click on an empty hex clears piece selection', async ({
  page,
}) => {
  await page.goto(URL)
  await waitForAppReady(page)

  const rock = await findPieceUid(page, { inventoryID: 'r1' })
  await clickPiece(page, rock)
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([rock])

  await clickHex(page, { q: 0, r: 0, altitude: 0 })
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([])
})

test('a plain click on an empty hex clears objective-marker selection', async ({
  page,
}) => {
  await page.goto(
    mapUrl(
      OBJECTIVE_MARKERS_FIXTURE_HEX_MAP,
      OBJECTIVE_MARKERS_FIXTURE_PIECE_IDS,
    ),
  )
  await waitForAppReady(page)

  await clickObjectiveMarker(page, 'objective-ground')
  await expect
    .poll(async () => (await snapshot(page))?.selectedObjectiveMarkerUID)
    .toBe('objective-ground')

  await clickHex(page, { q: 0, r: 0, altitude: 0 })
  await expect
    .poll(async () => (await snapshot(page))?.selectedObjectiveMarkerUID)
    .toBeNull()
})

test('a piece pen places on an empty hex without a selection error', async ({
  page,
}) => {
  await page.goto(URL)
  await waitForAppReady(page)
  await setPen(page, 'gn', 1)

  await clickHex(page, { q: 0, r: 0, altitude: 0 })

  await expect
    .poll(async () =>
      page.evaluate(() =>
        window.__TEST__
          ?.listPieces()
          .some(
            (piece) =>
              piece.inventoryID === 'gn1' &&
              piece.pieceCoords.q === 0 &&
              piece.pieceCoords.r === 0,
          ),
      ),
    )
    .toBe(true)
})

test('a camera drag over empty hexes keeps the current selection', async ({
  page,
}) => {
  await page.goto(URL)
  await waitForAppReady(page)

  const rock = await findPieceUid(page, { inventoryID: 'r1' })
  await clickPiece(page, rock)

  const [canvas, point] = await Promise.all([
    page.locator('canvas').first().boundingBox(),
    page.evaluate(
      () =>
        window.__TEST__?.screenPosOfHex({ q: 0, r: 0, altitude: 0 }) ?? null,
    ),
  ])
  if (!canvas || !point) throw new Error('Empty hex is not on screen')

  const x = canvas.x + point.x
  const y = canvas.y + point.y
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let step = 1; step <= 8; step++) {
    await page.mouse.move(x + step * 10, y - step * 5)
  }
  await page.mouse.up()
  await waitForAppReady(page)

  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([rock])
})

test('a camera drag ending over a piece keeps the current selection', async ({
  page,
}) => {
  await page.goto(URL)
  await waitForAppReady(page)

  const rock = await findPieceUid(page, { inventoryID: 'r1' })
  const sand = await findPieceUid(page, { inventoryID: 's1' })
  await clickPiece(page, sand)
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([sand])

  const canvas = await page.locator('canvas').first().boundingBox()
  const [empty, piece] = await Promise.all([
    page.evaluate(
      () =>
        window.__TEST__?.screenPosOfHex({ q: 2, r: 3, altitude: 0 }) ?? null,
    ),
    page.evaluate(
      (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
      rock,
    ),
  ])
  if (!canvas || !empty || !piece) {
    throw new Error('Camera-drag start or target is not on screen')
  }

  await page.mouse.move(canvas.x + empty.x, canvas.y + empty.y)
  await page.mouse.down()
  await page.mouse.move(canvas.x + empty.x + 8, canvas.y + empty.y)

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const currentPiece = await page.evaluate(
      (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
      rock,
    )
    if (!currentPiece) throw new Error('Rock is not on screen')
    await page.mouse.move(canvas.x + currentPiece.x, canvas.y + currentPiece.y)
    if ((await snapshot(page))?.hoveredPieceID === rock) break
  }

  await expect
    .poll(async () => (await snapshot(page))?.hoveredPieceID)
    .toBe(rock)
  await page.mouse.up()
  await waitForAppReady(page)

  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([sand])
})

test('castle wall hover follows neighboring walls and clears on a quick exit', async ({
  page,
}) => {
  await page.goto(CASTLE_WALL_URL)
  await waitForAppReady(page)

  const walls = await page.evaluate(() =>
    window.__TEST__
      ?.listPieces()
      .filter((piece) => piece.inventoryID === 'cwc')
      .map((piece) => piece.uid),
  )
  if (!walls || walls.length !== 2) {
    throw new Error('Castle wall hover fixture is incomplete')
  }
  const canvas = await page.locator('canvas').first().boundingBox()
  const first = await page.evaluate(
    (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
    walls[0],
  )
  const second = await page.evaluate(
    (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
    walls[1],
  )
  if (!canvas || !first || !second) {
    throw new Error('Castle wall hover target is not on screen')
  }

  await page.mouse.move(canvas.x + first.x, canvas.y + first.y)
  await expect
    .poll(async () => (await snapshot(page))?.hoveredPieceID)
    .toBe(walls[0])

  await page.mouse.move(canvas.x + second.x, canvas.y + second.y)
  await expect
    .poll(async () => (await snapshot(page))?.hoveredPieceID)
    .toBe(walls[1])

  await page.mouse.move(canvas.x - 5, canvas.y - 5)
  await expect.poll(async () => (await snapshot(page))?.hoveredPieceID).toBe('')
})

test('a moved release on a piece does not select it', async ({ page }) => {
  await page.goto(URL)
  await waitForAppReady(page)

  const rock = await findPieceUid(page, { inventoryID: 'r1' })
  const canvas = await page.locator('canvas').first().boundingBox()
  const empty = await page.evaluate(
    () => window.__TEST__?.screenPosOfHex({ q: 0, r: 0, altitude: 0 }) ?? null,
  )
  if (!canvas || !empty) throw new Error('Empty hex is not on screen')

  await page.mouse.move(canvas.x + empty.x, canvas.y + empty.y)
  await page.mouse.down()
  await page.mouse.move(canvas.x + empty.x + 8, canvas.y + empty.y)

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const currentPiece = await page.evaluate(
      (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
      rock,
    )
    if (!currentPiece) throw new Error('Rock is not on screen')
    await page.mouse.move(canvas.x + currentPiece.x, canvas.y + currentPiece.y)
    if ((await snapshot(page))?.hoveredPieceID === rock) break
  }

  await expect
    .poll(async () => (await snapshot(page))?.hoveredPieceID)
    .toBe(rock)
  await page.mouse.up()
  await waitForAppReady(page)

  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([])
})

test('a one-hex paint stroke returning to its start paints once and undoes once', async ({
  page,
}) => {
  await page.goto(URL)
  await waitForAppReady(page)
  await setPen(page, 'gn', 1)

  const before = await page.evaluate(() => window.__TEST__?.listPieces() ?? [])
  const canvas = await page.locator('canvas').first().boundingBox()
  const empty = await page.evaluate(
    () => window.__TEST__?.screenPosOfHex({ q: 0, r: 0, altitude: 0 }) ?? null,
  )
  if (!canvas || !empty) throw new Error('Empty hex is not on screen')
  const x = canvas.x + empty.x
  const y = canvas.y + empty.y

  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 8, y)
  await page.mouse.move(x, y)
  await page.mouse.up()
  await waitForAppReady(page)

  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
    .toBe(before.length + 1)
  await page.keyboard.press('Control+z')
  await expect
    .poll(async () => page.evaluate(() => window.__TEST__?.listPieces() ?? []))
    .toEqual(before)
})
