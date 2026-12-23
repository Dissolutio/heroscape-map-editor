import { expect, test, waitForAppReady } from './fixtures'
import { getBoardHex3DCoords } from '../src/utils/map-utils'

test('shows performance metrics only when explicitly enabled', async ({
  page,
}) => {
  await expect(page.getByTestId('performance-overlay')).toHaveCount(0)
  await page.goto('/hs?e2e=1&perf=1')
  await waitForAppReady(page)
  const overlay = page.getByTestId('performance-overlay')
  await expect(overlay).toBeVisible()
  await expect(overlay).toContainText('FPS:')
  await expect(overlay).toContainText('Raycast:')
  await expect(overlay).toContainText('Pointer split')
  await expect(overlay).toContainText('React MapDisplay3D:')
  await expect(overlay).toContainText('Typed arrays:')
  await expect(overlay).toContainText('Top draw-call sources:')
  const subscriberCount = await overlay
    .innerText()
    .then((text) => Number(text.match(/subscribers: (\d+)/)?.[1]))
  expect(subscriberCount).toBeGreaterThan(3)
  await expect(
    page.getByRole('button', { name: /run .* benchmark/i }),
  ).toBeVisible()
})

test('benchmarks each renderer in software WebGL', async ({ page }) => {
  test.setTimeout(180_000)
  const reports: unknown[] = []

  for (const [renderer, query] of [
    ['old', ''],
    ['per-hex', '&perHexLand=1'],
  ]) {
    await page.goto(`/hs?e2e=1&perf=1&perfSeconds=1${query}`)
    await waitForAppReady(page)
    await page.evaluate(() => {
      const target = window as Window & { __perfResults?: unknown }
      target.__perfResults = undefined
      window.addEventListener(
        'hexoscape-performance-benchmark-complete',
        (event) => {
          target.__perfResults = (event as CustomEvent<unknown>).detail
        },
        { once: true },
      )
    })
    await page.getByRole('button', { name: /run .* benchmark/i }).click()
    await page.waitForFunction(
      () =>
        typeof (window as Window & { __perfResults?: unknown })
          .__perfResults !== 'undefined',
      null,
      { timeout: 120_000 },
    )
    const report = await page.evaluate(
      () =>
        (window as Window & { __perfResults?: unknown }).__perfResults ?? null,
    )
    expect(report).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          resources: expect.objectContaining({
            typedArrayBytes: expect.any(Number),
            instanceMeshCount: expect.any(Number),
            topDrawCallSources: expect.any(Array),
          }),
          pointer: expect.objectContaining({
            pointerEventMsPerPointerMove: expect.any(Number),
            r3fDispatchMsPerPointerMove: expect.any(Number),
            appPointerHandlerMsPerPointerMove: expect.any(Number),
          }),
        }),
      ]),
    )
    reports.push({ renderer, report })
  }

  console.log(
    `Headless software-rendering performance baseline: ${JSON.stringify(reports)}`,
  )
  expect(reports).toHaveLength(2)
})

test('measures a compact 5,000-piece map with the infinite-grid preview', async ({
  page,
}) => {
  test.setTimeout(300_000)
  const width = 80
  const pieceCount = 5_000
  const boardPieces = Array.from({ length: pieceCount }, (_, index) => {
    const r = Math.floor(index / width)
    const q = (index % width) - Math.floor(r / 2)
    return {
      uid: `baseline-${index}`,
      inventoryID: 'g1',
      altitude: 0,
      rotation: 0,
      pieceCoords: { q, r, s: -q - r },
    }
  })
  const benchmarkMap = {
    hexMap: {
      id: 'five-thousand-piece-baseline',
      name: '5,000 Piece Baseline',
      author: 'e2e',
      version: 1,
      shape: 'rectangle',
      width,
      length: width,
    },
    boardPieces,
  }
  await page.addInitScript(() => {
    localStorage.setItem(
      'settings',
      JSON.stringify({ v: 1, values: { isShowInfiniteGrid: true } }),
    )
  })
  await page.route('**/json-maps/All_Tiles_SVG_Test.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(benchmarkMap),
    }),
  )

  await page.goto('/hs?e2e=1&perf=1&perfSeconds=2')
  await waitForAppReady(page)
  await page.evaluate(() => {
    const target = window as Window & { __perfResults?: unknown }
    target.__perfResults = undefined
    window.addEventListener(
      'hexoscape-performance-benchmark-complete',
      (event) => {
        target.__perfResults = (event as CustomEvent<unknown>).detail
      },
      { once: true },
    )
  })

  const loadStartedAt = Date.now()
  await page.getByRole('button', { name: /run .* benchmark/i }).click()
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().pieceCount === 5_000,
    null,
    { timeout: 180_000 },
  )
  const loadMs = Date.now() - loadStartedAt
  await page.waitForFunction(
    () =>
      typeof (window as Window & { __perfResults?: unknown }).__perfResults !==
      'undefined',
    null,
    { timeout: 120_000 },
  )

  const report = await page.evaluate(
    () =>
      (window as Window & { __perfResults?: unknown }).__perfResults as
        | Array<{
            camera: {
              p50Ms: number
              p95Ms: number
              maxMs: number
            }
            pointer: {
              p50Ms: number
              p95Ms: number
              maxMs: number
            }
            resources: {
              typedArrayBytes: number
              instanceMeshCount: number
              topDrawCallSources: unknown[]
            }
          }>
        | undefined,
  )
  expect(report).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        camera: expect.objectContaining({
          p50Ms: expect.any(Number),
          p95Ms: expect.any(Number),
          maxMs: expect.any(Number),
        }),
        pointer: expect.objectContaining({
          p50Ms: expect.any(Number),
          p95Ms: expect.any(Number),
          maxMs: expect.any(Number),
        }),
        resources: expect.objectContaining({
          typedArrayBytes: expect.any(Number),
          instanceMeshCount: expect.any(Number),
          topDrawCallSources: expect.any(Array),
        }),
      }),
    ]),
  )

  const paint = await page.evaluate(() => {
    const startedAt = performance.now()
    const accepted =
      window.__TEST__?.paintPiece('g1', { q: 40, r: 79, s: -119 }, 0) ?? false
    return { accepted, durationMs: performance.now() - startedAt }
  })
  expect(paint.accepted).toBe(true)
  console.log(
    `5,000-piece compact software-WebGL measurement with infinite-grid preview: ${JSON.stringify(
      {
        loadMs,
        report,
        paint,
      },
    )}`,
  )
})

test('animates 500 selected pieces on a 5,000-piece Low-tier map', async ({
  page,
}) => {
  test.setTimeout(300_000)
  const width = 80
  const pieceCount = 5_000
  const selectedPieceCount = 500
  const benchmarkSelection = Array.from(
    { length: selectedPieceCount },
    (_, index) => {
      const r = 25 + Math.floor(index / 25)
      const column = 28 + (index % 25)
      const q = column - Math.floor(r / 2)
      return {
        uid: `motion-benchmark-${index}`,
        inventoryID: 'g1',
        altitude: 0,
        rotation: 0,
        pieceCoords: { q, r, s: -q - r },
      }
    },
  )
  const remotePieces = []
  for (let r = 0; r < width; r += 1) {
    for (let column = 0; column < width; column += 1) {
      if (r >= 20 && r < 60 && column >= 20 && column < 60) continue
      const q = column - Math.floor(r / 2)
      remotePieces.push({
        uid: `motion-benchmark-${selectedPieceCount + remotePieces.length}`,
        inventoryID: 'g1',
        altitude: 0,
        rotation: 0,
        pieceCoords: { q, r, s: -q - r },
      })
      if (remotePieces.length === pieceCount - selectedPieceCount) break
    }
    if (remotePieces.length === pieceCount - selectedPieceCount) break
  }
  const boardPieces = [...benchmarkSelection, ...remotePieces]
  const benchmarkMap = {
    hexMap: {
      id: 'five-thousand-piece-motion-benchmark',
      name: '5,000 Piece Motion Benchmark',
      author: 'e2e',
      version: 1,
      shape: 'rectangle',
      width,
      length: width,
    },
    boardPieces,
  }
  await page.route('**/json-maps/All_Tiles_SVG_Test.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(benchmarkMap),
    }),
  )

  await page.goto('/hs?e2e=1&perf=1&perfSeconds=1')
  await waitForAppReady(page)
  await page.getByRole('button', { name: /run .* benchmark/i }).click()
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().pieceCount === 5_000,
    null,
    { timeout: 180_000 },
  )
  const selectedPieces = await page.evaluate(() =>
    window.__TEST__?.listPieces().filter((piece) => {
      const column = piece.pieceCoords.q + Math.floor(piece.pieceCoords.r / 2)
      return (
        piece.pieceCoords.r >= 25 &&
        piece.pieceCoords.r < 45 &&
        column >= 28 &&
        column < 53
      )
    }),
  )
  if (selectedPieces?.length !== 500) {
    throw new Error(
      `Expected 500 benchmark pieces, got ${selectedPieces?.length}`,
    )
  }

  const selectionCenter = getBoardHex3DCoords({
    q: 23,
    r: 34,
    s: -57,
    altitude: 1,
  })
  const cameraPose = await page.evaluate(() => window.__TEST__?.cameraPose())
  if (!cameraPose) throw new Error('Could not read the benchmark camera')
  const [targetX, targetY, targetZ] = cameraPose.target
  const [positionX, positionY, positionZ] = cameraPose.position
  const dx = selectionCenter.x - targetX
  const dy = selectionCenter.y - targetY
  const dz = selectionCenter.z - targetZ
  const centeredPosition: [number, number, number] = [
    positionX + dx,
    positionY + dy,
    positionZ + dz,
  ]
  const centeredTarget: [number, number, number] = [
    selectionCenter.x,
    selectionCenter.y,
    selectionCenter.z,
  ]
  await page.evaluate(
    ({ position, target }) => window.__TEST__?.setCamera(position, target),
    {
      position: centeredPosition,
      target: centeredTarget,
    },
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('The 3D canvas is not visible')
  await page.mouse.move(
    canvas.x + canvas.width / 2,
    canvas.y + canvas.height / 2,
  )
  await page.keyboard.down('Control')
  for (let step = 0; step < 12; step += 1) {
    const zoom = await page.evaluate(
      () => window.__TEST__?.cameraPose()?.zoom ?? 0,
    )
    if (zoom <= 8) break
    await page.mouse.wheel(0, 100)
  }
  await page.keyboard.up('Control')

  await page.evaluate(
    (ids) => window.__TEST__?.setSelectedPieceIDs(ids),
    [
      ...selectedPieces
        .filter(
          ({ pieceCoords }) =>
            pieceCoords.r !== 34 ||
            pieceCoords.q + Math.floor(pieceCoords.r / 2) !== 40,
        )
        .map(({ uid }) => uid),
      selectedPieces.find(
        ({ pieceCoords }) =>
          pieceCoords.r === 34 &&
          pieceCoords.q + Math.floor(pieceCoords.r / 2) === 40,
      )?.uid,
    ].filter((uid): uid is string => Boolean(uid)),
  )
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs.length),
    )
    .toBe(500)

  const firstUID = selectedPieces[Math.floor(selectedPieces.length / 2)].uid
  await page.evaluate(() => {
    const target = window as Window & { __motionFrameTimes?: number[] }
    const frameTimes: number[] = []
    let previous = 0
    const startedAt = performance.now()
    const sample = (time: number) => {
      if (previous > 0) frameTimes.push(time - previous)
      previous = time
      if (time - startedAt < 5_000) requestAnimationFrame(sample)
      else target.__motionFrameTimes = frameTimes
    }
    requestAnimationFrame(sample)
  })
  const callsBefore = await page.evaluate(() => window.__TEST__?.stats().calls)
  const rotated = await page.evaluate(
    () => window.__TEST__?.rotateSelectedPieces(1) ?? false,
  )
  expect(rotated).toBe(true)
  await expect
    .poll(async () =>
      page.evaluate(
        (uid) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === uid)
            ?.rotation,
        firstUID,
      ),
    )
    .not.toBe(0)
  await page.waitForFunction(
    () =>
      new Set(
        window.__TEST__
          ?.rotationPresentations()
          .flatMap(({ uid }) => (uid ? [uid] : [])),
      ).size === 500,
    null,
    { timeout: 30_000 },
  )
  const callsDuring = await page.evaluate(() => window.__TEST__?.stats().calls)
  await page.waitForTimeout(5_050)
  const frameTimes = await page.evaluate(
    () =>
      (window as Window & { __motionFrameTimes?: number[] })
        .__motionFrameTimes ?? [],
  )
  const sortedFrameTimes = [...frameTimes].sort((a, b) => a - b)
  const p95FrameMs =
    sortedFrameTimes[Math.floor(sortedFrameTimes.length * 0.95)] ?? 0
  const maxFrameMs = Math.max(0, ...frameTimes)
  console.log(
    `5,000-piece Low-tier selection motion: ${JSON.stringify({
      selected: selectedPieces.length,
      sampledFrames: frameTimes.length,
      p95FrameMs,
      maxFrameMs,
      callsBefore,
      callsDuring,
    })}`,
  )
})

test('isolates pointer costs when the R3F event manager is disabled', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.goto('/hs?e2e=1&perf=1&perfNoEvents=1&perfSeconds=1')
  await waitForAppReady(page)
  await page.evaluate(() => {
    const target = window as Window & { __perfResults?: unknown }
    target.__perfResults = undefined
    window.addEventListener(
      'hexoscape-performance-benchmark-complete',
      (event) => {
        target.__perfResults = (event as CustomEvent<unknown>).detail
      },
      { once: true },
    )
  })

  await page.getByRole('button', { name: /run .* benchmark/i }).click()
  await page.waitForFunction(
    () =>
      typeof (window as Window & { __perfResults?: unknown }).__perfResults !==
      'undefined',
    null,
    { timeout: 90_000 },
  )
  const report = await page.evaluate(
    () =>
      (window as Window & { __perfResults?: unknown }).__perfResults as
        | Array<{
            r3fEventsDisabled: boolean
            pointer: {
              pointerEventsPerSecond: number
              raycastMsPerPointerMove: number
              r3fDispatchMsPerPointerMove: number
            }
          }>
        | undefined,
  )
  console.log(`R3F-events-disabled pointer baseline: ${JSON.stringify(report)}`)
  expect(report?.[0]?.r3fEventsDisabled).toBe(true)
  expect(report?.[0]?.pointer.pointerEventsPerSecond).toBeGreaterThan(0)
  expect(report?.[0]?.pointer.raycastMsPerPointerMove).toBe(0)
  expect(report?.[0]?.pointer.r3fDispatchMsPerPointerMove).toBe(0)
})
