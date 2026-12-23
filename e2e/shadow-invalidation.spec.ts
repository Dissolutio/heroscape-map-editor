import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import {
  clickHex,
  clickPiece,
  expect,
  findPieceUid,
  mapUrl,
  recordRotationPresentations,
  setPen,
  startDrag,
  test,
  waitForAppReady,
  waitForStillMap,
} from './fixtures'

const shadowCount = async (page: import('@playwright/test').Page) =>
  Number(
    await page
      .locator('canvas[data-engine]')
      .getAttribute('data-shadow-render-count'),
  )

async function enableShadows(page: import('@playwright/test').Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      'settings',
      JSON.stringify({
        v: 1,
        values: { isLightsAndShadowsRender: true },
      }),
    )
  })
}

async function waitForStableShadowCount(
  page: import('@playwright/test').Page,
  stableMs: number,
) {
  await page.evaluate(
    (duration) =>
      new Promise<void>((resolve) => {
        const canvas = document.querySelector('canvas[data-engine]')
        const read = () => canvas?.getAttribute('data-shadow-render-count')
        let last = read()
        let stableSince = performance.now()
        const next = () => {
          const current = read()
          if (current !== last) {
            last = current
            stableSince = performance.now()
          }
          if (performance.now() - stableSince >= duration) resolve()
          else requestAnimationFrame(next)
        }
        requestAnimationFrame(next)
      }),
    stableMs,
  )
}

async function waitForPreviewFrame(
  page: import('@playwright/test').Page,
  previousFrameCount: number,
) {
  await page.waitForFunction(
    (previous) => (window.__READY_DEBUG__?.frameCount ?? 0) > previous,
    previousFrameCount,
  )
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )
}

async function expectShadowRefreshToSettle(
  page: import('@playwright/test').Page,
  before: number,
) {
  await waitForStableShadowCount(page, 1000)
  const settled = await shadowCount(page)
  expect(settled).toBeGreaterThan(before)
  await waitForStableShadowCount(page, 1000)
  expect(await shadowCount(page)).toBe(settled)
}

test('refreshes shadows for a late piece mount but not for camera orbit', async ({
  page,
}) => {
  await enableShadows(page)
  await page.goto(mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)

  const beforePlacement = await shadowCount(page)
  await setPen(page, 'gn', 1)
  await clickHex(page, { q: 0, r: 0, altitude: 0 })
  await page.waitForFunction(() =>
    window.__TEST__?.listPieces().some((piece) => piece.inventoryID === 'gn1'),
  )
  await waitForAppReady(page)
  await expect.poll(() => shadowCount(page)).toBeGreaterThan(beforePlacement)
  // the settle window, late model loads and the billboard warm-up (4 s) can
  // add shadow renders after placement: wait until the count has been still
  // for 5 seconds of wall-clock time
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const canvas = document.querySelector('canvas[data-engine]')
        const read = () => canvas?.getAttribute('data-shadow-render-count')
        let last = read()
        let stableSince = performance.now()
        const next = () => {
          const now = read()
          if (now !== last) {
            last = now
            stableSince = performance.now()
          }
          if (performance.now() - stableSince >= 5000) resolve()
          else requestAnimationFrame(next)
        }
        requestAnimationFrame(next)
      }),
  )
  const afterPlacement = await shadowCount(page)

  const pose = await page.evaluate(() => window.__TEST__?.cameraPose())
  if (!pose) throw new Error('Camera pose is unavailable')
  // The shadow count can still tick now and then with no store change (the
  // recorded triggers show none). So compare a stretch of camera moves with an
  // idle stretch of the same length: a render per move would add one per move.
  const movesStart = Date.now()
  for (let move = 1; move <= 15; move += 1) {
    await page.evaluate(
      async ({ position, target, offset }) =>
        window.__TEST__?.setCamera(
          [position[0] + offset, position[1], position[2]],
          target,
        ),
      { ...pose, offset: move },
    )
  }
  const afterMoves = await shadowCount(page)
  const movesMs = Date.now() - movesStart
  await page.waitForTimeout(movesMs)
  const afterIdle = await shadowCount(page)

  const triggers = await page
    .locator('canvas[data-engine]')
    .getAttribute('data-shadow-triggers')
  const moveRenders = afterMoves - afterPlacement
  const idleRenders = afterIdle - afterMoves
  expect(
    moveRenders,
    `moves added ${moveRenders} shadow renders, idle added ${idleRenders}; triggers (latest last): ${triggers}`,
  ).toBeLessThanOrEqual(idleRenders + 2)
})

test('refreshes shadows throughout a turn and after the real piece returns', async ({
  page,
}) => {
  await enableShadows(page)
  await page.goto(mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)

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
  if (!point) throw new Error('piece is not on screen')
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('canvas is unavailable')

  const turnFrames = await recordRotationPresentations(page)
  const beforeTurn = await shadowCount(page)
  await page.mouse.move(canvas.x + point.x, canvas.y + point.y)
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
    .poll(() =>
      page.evaluate(
        (pieceUID) =>
          !window.__TEST__
            ?.rotationPresentations()
            .some(
              (presentation) =>
                presentation.kind === 'placed' && presentation.uid === pieceUID,
            ),
        uid,
      ),
    )
    .toBe(true)
  const triggers = JSON.parse(
    (await page
      .locator('canvas[data-engine]')
      .getAttribute('data-shadow-triggers')) ?? '[]',
  ) as string[]
  expect(triggers).toContain('motion')
  expect(triggers).toContain('motion-settled')

  await waitForStableShadowCount(page, 1000)
  const settledCount = await shadowCount(page)
  await waitForStableShadowCount(page, 1000)
  expect(await shadowCount(page)).toBe(settledCount)
  expect(settledCount - beforeTurn).toBeGreaterThan(3)

  const sandUID = await findPieceUid(page, {
    inventoryID: 's1',
    q: 1,
    r: 3,
  })
  const beforeMove = await shadowCount(page)
  await clickPiece(page, sandUID)
  await page
    .getByRole('button', { name: 'Move selected piece 1 hex east' })
    .click()
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === sandUID)?.pieceCoords
    })
    .toEqual({ q: 2, r: 3, s: -5 })
  await expectShadowRefreshToSettle(page, beforeMove)

  const rockUID = await findPieceUid(page, {
    inventoryID: 'r1',
    q: 1,
    r: 2,
  })
  const beforeDrag = await shadowCount(page)
  await clickPiece(page, rockUID)
  await startDrag(page, rockUID, { q: 2, r: 2, altitude: 1 })
  expect(
    await page.evaluate(() => window.__TEST__?.shadowPreviewCasterCount()),
  ).toBe(0)
  await page.mouse.up()
  await expect
    .poll(async () => {
      const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
      return pieces?.find((piece) => piece.uid === rockUID)?.pieceCoords
    })
    .toEqual({ q: 2, r: 2, s: -4 })
  await expectShadowRefreshToSettle(page, beforeDrag)

  const beforeShift = await shadowCount(page)
  await page.getByRole('button', { name: 'Map menu' }).click()
  await page.getByRole('button', { name: 'Resize / Shift' }).click()
  await page.getByRole('button', { name: 'Move all pieces 1 hex east' }).click()
  await expectShadowRefreshToSettle(page, beforeShift)
})

test('pen previews never cast shadows while moving across and off the table', async ({
  page,
}) => {
  await enableShadows(page)
  await page.goto(mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)
  await setPen(page, 'tr10', 0)
  await waitForStillMap(page)

  const canvas = await page.locator('canvas').first().boundingBox()
  const firstHex = await page.evaluate(
    () => window.__TEST__?.screenPosOfHex({ q: 2, r: 1, altitude: 0 }) ?? null,
  )
  const secondHex = await page.evaluate(
    () => window.__TEST__?.screenPosOfHex({ q: 3, r: 1, altitude: 0 }) ?? null,
  )
  if (!canvas || !firstHex || !secondHex) {
    throw new Error('preview points are unavailable')
  }

  await page.mouse.move(canvas.x + firstHex.x, canvas.y + firstHex.y)
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().hoveredHex ?? null),
    )
    .toEqual({ q: 2, r: 1 })
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__TEST__?.snapshot().placementPreview !== null,
      ),
    )
    .toBe(true)
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__TEST__
          ?.snapshot()
          .previewMeshes.some(
            (mesh) => mesh.family === 'evergreenTree' && mesh.part === 'tree',
          ),
      ),
    )
    .toBe(true)
  let frameCount = await page.evaluate(
    () => window.__READY_DEBUG__?.frameCount ?? 0,
  )
  await waitForPreviewFrame(page, frameCount)
  expect(
    await page.evaluate(() => window.__TEST__?.shadowPreviewCasterCount()),
  ).toBe(0)

  frameCount = await page.evaluate(
    () => window.__READY_DEBUG__?.frameCount ?? 0,
  )
  await page.mouse.move(canvas.x + secondHex.x, canvas.y + secondHex.y)
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().hoveredHex ?? null),
    )
    .toEqual({ q: 3, r: 1 })
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__TEST__?.snapshot().placementPreview !== null,
      ),
    )
    .toBe(true)
  await waitForPreviewFrame(page, frameCount)
  expect(
    await page.evaluate(() => window.__TEST__?.shadowPreviewCasterCount()),
  ).toBe(0)

  frameCount = await page.evaluate(
    () => window.__READY_DEBUG__?.frameCount ?? 0,
  )
  await page.mouse.move(5, 5)
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__TEST__?.snapshot().placementPreview === null,
      ),
    )
    .toBe(true)
  await waitForPreviewFrame(page, frameCount)
  expect(
    await page.evaluate(() => window.__TEST__?.shadowPreviewCasterCount()),
  ).toBe(0)
})
