import { resolve } from 'node:path'
import { openSettingsTab, setEditorView } from './settings'
import { Pieces } from '../src/types'
import { PNG } from 'pngjs'
import {
  expect,
  clickHex,
  findPieceUid,
  mapUrl,
  setPen,
  test,
  waitForAppReady,
  waitForStillMap,
  viewFromAbove,
} from './fixtures'
import type { Page } from '@playwright/test'

const MAP_URL = mapUrl(
  {
    id: 'e2e-box-selection',
    name: 'E2E Box Selection',
    version: 1,
    shape: 'rectangle',
    width: 6,
    length: 6,
  },
  ['0~0~2~0~g1', '0~2~2~0~g1', '0~4~2~0~g1', '0~2~5~0~s1', '0~0~5~0~r1'],
)
const STACKED_MAP_URL = `${mapUrl(
  {
    id: 'e2e-box-buried',
    name: 'E2E Box Buried',
    version: 1,
    shape: 'rectangle',
    width: 6,
    length: 6,
  },
  ['0~2~2~0~g1', `1~2~2~0~${Pieces.glyphPower}`, '1~2~2~0~g1'],
)}&perHexLand=1&graphicsTier=medium`
const EXPOSED_COVE_URL = `${mapUrl(
  {
    id: 'e2e-box-exposed-cove',
    name: 'E2E Box Exposed Cove',
    version: 1,
    shape: 'rectangle',
    width: 2,
    length: 2,
  },
  ['0~0~0~0~w1', '0~1~0~0~g1', '1~1~0~3~g2'],
)}&perHexLand=1&graphicsTier=medium`

async function setCameraMode(page: Page, mode: "Bird's eye" | 'Free camera') {
  await setEditorView(page, mode === "Bird's eye" ? '2d' : '3d')
  const settings = page.getByRole('region', {
    name: 'Settings',
    exact: true,
  })
  if (await settings.isVisible()) {
    await settings.getByRole('button', { name: 'Close settings' }).click()
  }
  await waitForAppReady(page)
}

async function setBirdsEyeLook(page: Page, look: 'Models' | 'Flat tiles') {
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: "Bird's eye look" }).click()
  await page.getByRole('option', { name: look }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
}

async function screenPoint(page: Page, uid: string) {
  return page.evaluate(
    (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
    uid,
  )
}

async function previewUIDs(preview: ReturnType<Page['locator']>) {
  return preview.evaluateAll((elements) =>
    elements
      .map((element) => element.getAttribute('data-preview-piece-uid'))
      .filter((uid): uid is string => uid !== null)
      .sort(),
  )
}

async function dragBox(
  page: Page,
  start: { x: number; y: number },
  end: { x: number; y: number },
) {
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('The 3D canvas is not visible')
  await page.keyboard.down('Shift')
  await page.mouse.move(canvas.x + start.x, canvas.y + start.y)
  await page.mouse.down()
  await page.mouse.move(canvas.x + end.x, canvas.y + end.y, { steps: 8 })
}

async function finishBox(page: Page) {
  await page.mouse.up()
  await page.keyboard.up('Shift')
}

async function shiftClick(page: Page, x: number, y: number) {
  await page.keyboard.down('Shift')
  await page.mouse.click(x, y)
  await page.keyboard.up('Shift')
}

async function modifierDragBox(
  page: Page,
  modifiers: Array<'Control' | 'Meta' | 'Shift'>,
  start: { x: number; y: number },
  end: { x: number; y: number },
) {
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('The 3D canvas is not visible')
  for (const modifier of modifiers) await page.keyboard.down(modifier)
  await page.mouse.move(canvas.x + start.x, canvas.y + start.y)
  await page.mouse.down()
  await page.mouse.move(canvas.x + end.x, canvas.y + end.y, { steps: 8 })
  await page.mouse.up()
  for (const modifier of [...modifiers].reverse()) {
    await page.keyboard.up(modifier)
  }
}

async function boxAt(
  page: Page,
  center: { x: number; y: number },
  modifiers: Array<'Control' | 'Meta' | 'Shift'>,
) {
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('The 3D canvas is not visible')
  for (const modifier of modifiers) await page.keyboard.down(modifier)
  await page.mouse.move(canvas.x + center.x - 4, canvas.y + center.y - 4)
  await page.mouse.down()
  await page.mouse.move(canvas.x + center.x + 4, canvas.y + center.y + 4, {
    steps: 8,
  })
}

async function setViewingLevel(page: Page, targetLevel: number) {
  let viewingLevel = await page.evaluate(
    () => window.__TEST__?.snapshot().viewingLevel ?? 0,
  )
  while (viewingLevel < targetLevel) {
    await page.keyboard.press('PageUp')
    viewingLevel = await page.evaluate(
      () => window.__TEST__?.snapshot().viewingLevel ?? 0,
    )
  }
  expect(viewingLevel).toBe(targetLevel)
}

async function visibleWaterEdgePoint(page: Page) {
  const edges = await Promise.all(
    Array.from({ length: 6 }, (_, edge) =>
      page.evaluate(
        (edgeIndex) =>
          window.__TEST__?.screenPosOfHexEdge({
            q: 0,
            r: 0,
            altitude: 1,
            edge: edgeIndex,
            surface: 'fluid',
          }) ?? null,
        edge,
      ),
    ),
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas || edges.some((point) => !point)) {
    throw new Error('The water cap edges are not on screen')
  }
  const image = PNG.sync.read(await page.screenshot())
  const score = (point: { x: number; y: number }) => {
    let bluePixels = 0
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const x = Math.round(canvas.x + point.x + dx)
        const y = Math.round(canvas.y + point.y + dy)
        const offset = (y * image.width + x) * 4
        const red = image.data[offset]
        const green = image.data[offset + 1]
        const blue = image.data[offset + 2]
        if (blue > red * 1.25 && green > red * 1.15 && blue > 45) {
          bluePixels += 1
        }
      }
    }
    return bluePixels
  }
  const candidates = edges
    .map((point) => (point ? { point, score: score(point) } : null))
    .filter(
      (
        candidate,
      ): candidate is { point: { x: number; y: number }; score: number } =>
        candidate !== null,
    )
    .sort((first, second) => second.score - first.score)
  const visible = candidates[0]
  if (!visible || visible.score === 0) {
    throw new Error('No rendered water-cap edge was found')
  }
  return visible.point
}

async function finishModifierBox(
  page: Page,
  modifiers: Array<'Control' | 'Meta' | 'Shift'>,
) {
  await page.mouse.up()
  for (const modifier of [...modifiers].reverse()) {
    await page.keyboard.up(modifier)
  }
}

async function rayOracle(
  page: Page,
  rectangle: { left: number; top: number; right: number; bottom: number },
  includeOccluded: boolean,
  eligibleUIDs: readonly string[],
) {
  return page.evaluate(
    ({ rectangle, includeOccluded, eligibleUIDs }) => {
      const eligible = new Set(eligibleUIDs)
      const hits = new Set<string>()
      const columns = Math.ceil(
        (rectangle.right - rectangle.left) * window.devicePixelRatio,
      )
      const rows = Math.ceil(
        (rectangle.bottom - rectangle.top) * window.devicePixelRatio,
      )
      const sample = (column: number, row: number) => {
        const point = {
          x:
            rectangle.left +
            (column * (rectangle.right - rectangle.left)) / columns,
          y: rectangle.top + (row * (rectangle.bottom - rectangle.top)) / rows,
        }
        for (const uid of window.__TEST__?.raycastPieceUIDsAt(
          point,
          includeOccluded,
        ) ?? []) {
          if (eligible.has(uid)) hits.add(uid)
        }
      }
      for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < columns; x += 1) sample(x + 0.5, y + 0.5)
      }
      // X-ray compares exact shapes, not pixels, so a piece that only touches
      // the box's edge counts too.
      if (includeOccluded) {
        for (let x = 0; x <= columns; x += 0.5) {
          sample(x, 0)
          sample(x, rows)
        }
        for (let y = 0; y <= rows; y += 0.5) {
          sample(0, y)
          sample(columns, y)
        }
      }
      return [...hits].sort()
    },
    { rectangle, includeOccluded, eligibleUIDs },
  )
}

async function rayHitPoint(page: Page, uid: string) {
  return page.evaluate((pieceUID) => {
    const center = window.__TEST__?.screenPosOfPiece(pieceUID)
    if (!center) return null
    for (let radius = 0; radius <= 12; radius += 2) {
      for (let y = -radius; y <= radius; y += 2) {
        for (let x = -radius; x <= radius; x += 2) {
          const point = { x: center.x + x, y: center.y + y }
          if (
            window.__TEST__?.raycastPieceUIDsAt(point, false).includes(pieceUID)
          ) {
            return point
          }
        }
      }
    }
    return null
  }, uid)
}

const REAL_MAP_CASES = [
  {
    name: 'Shattered Table, Low, Free camera, DPR 1',
    mapFile: undefined,
    inventoryIDs: ['lwp'],
    tier: 'low' as const,
    cameraMode: 'Free camera' as const,
    birdsEyeLook: undefined,
    deviceScaleFactor: 1,
  },
  {
    name: 'Shattered Table, High, Free camera, DPR 1',
    mapFile: undefined,
    inventoryIDs: ['lwp'],
    tier: 'high' as const,
    cameraMode: 'Free camera' as const,
    birdsEyeLook: undefined,
    deviceScaleFactor: 1,
  },
  {
    name: 'Uncharted Isle, Low, Bird’s eye, DPR 2',
    mapFile: 'Web_2_Uncharted_Isle.json',
    inventoryIDs: ['tp15'],
    tier: 'low' as const,
    cameraMode: "Bird's eye" as const,
    birdsEyeLook: 'Models' as const,
    deviceScaleFactor: 2,
  },
  {
    name: 'Uncharted Isle, Medium, Free camera, DPR 1',
    mapFile: 'Web_2_Uncharted_Isle.json',
    inventoryIDs: ['tp15'],
    tier: 'medium' as const,
    cameraMode: 'Free camera' as const,
    birdsEyeLook: undefined,
    deviceScaleFactor: 1,
  },
  {
    name: 'Shattered Table, Medium, Bird’s eye Flat tiles, DPR 2',
    mapFile: undefined,
    inventoryIDs: ['g1', 'g2', 's1', 's2'],
    tier: 'medium' as const,
    cameraMode: "Bird's eye" as const,
    birdsEyeLook: 'Flat tiles' as const,
    deviceScaleFactor: 2,
  },
  {
    name: 'Uncharted Isle, High, Bird’s eye Flat tiles, DPR 2',
    mapFile: 'Web_2_Uncharted_Isle.json',
    inventoryIDs: ['g1', 'g2', 's1', 's2'],
    tier: 'high' as const,
    cameraMode: "Bird's eye" as const,
    birdsEyeLook: 'Flat tiles' as const,
    deviceScaleFactor: 2,
  },
] as const

for (const testCase of REAL_MAP_CASES) {
  test.describe(testCase.name, () => {
    test.use({ deviceScaleFactor: testCase.deviceScaleFactor })

    test('box selection matches a fine independent ray-pick grid', async ({
      page,
    }) => {
      // Thousands of rays on a real map, with software rendering.
      test.setTimeout(240_000)
      const tierParams =
        testCase.tier === 'low'
          ? ''
          : `&perHexLand=1&graphicsTier=${testCase.tier}`
      await page.goto(`/hs?e2e=1${tierParams}`)
      await waitForAppReady(page)
      if (testCase.mapFile) {
        await page
          .locator('#jsonupload')
          .setInputFiles(resolve('public/json-maps', testCase.mapFile))
        await waitForAppReady(page)
      }
      await page.waitForFunction(
        (tier) => window.__TEST__?.isGraphicsTierReady(tier) === true,
        testCase.tier,
      )
      await setCameraMode(page, testCase.cameraMode)
      if (testCase.birdsEyeLook) {
        await setBirdsEyeLook(page, testCase.birdsEyeLook)
      }
      await setPen(page, 'select', 1)

      const pose = await page.evaluate(() => window.__TEST__?.cameraPose())
      if (!pose) throw new Error('No camera pose')
      const [x, y, z] = pose.position
      const [targetX, targetY, targetZ] = pose.target
      await page.evaluate(
        ({ position, target }) => window.__TEST__?.setCamera(position, target),
        {
          position: [
            targetX + (x - targetX) * 0.8 + 0.4,
            targetY + (y - targetY) * 0.8 + 0.3,
            targetZ + (z - targetZ) * 0.8,
          ] as [number, number, number],
          target: [targetX + 0.3, targetY, targetZ] as [number, number, number],
        },
      )
      await waitForAppReady(page)

      const canvas = await page.locator('canvas').first().boundingBox()
      if (!canvas) throw new Error('The 3D canvas is not visible')
      const targetInventoryIDs: readonly string[] = [...testCase.inventoryIDs]
      // In Bird's eye only the viewed level can be selected, so fall back to
      // pieces there when none of the named ones are on it.
      const targetUIDs = await page.evaluate((inventoryIDs) => {
        const eligible = new Set(window.__TEST__?.selectionEligibleUIDs())
        const pieces = (window.__TEST__?.listPieces() ?? []).filter((piece) =>
          eligible.has(piece.uid),
        )
        const named = pieces.filter((piece) =>
          inventoryIDs.includes(piece.inventoryID),
        )
        return (named.length ? named : pieces)
          .slice(0, 12)
          .map((piece) => piece.uid)
      }, targetInventoryIDs)
      const points = (
        await Promise.all(targetUIDs.map((uid) => rayHitPoint(page, uid)))
      ).filter((point): point is { x: number; y: number } => point !== null)
      expect(points.length).toBeGreaterThan(0)

      const expectedSelection = new Set<string>()
      const eligibleUIDs = await page.evaluate(
        () => window.__TEST__?.selectionEligibleUIDs() ?? [],
      )
      const overlay = page.getByTestId('box-selection-overlay')
      const preview = overlay.locator('[data-preview-piece-uid]')
      for (const [index, point] of points.slice(0, 3).entries()) {
        const rectangle = {
          left: Math.max(0, point.x - 4),
          top: Math.max(0, point.y - 4),
          right: Math.min(canvas.width, point.x + 4),
          bottom: Math.min(canvas.height, point.y + 4),
        }
        const includeOccluded = index % 2 === 1
        const modifier = includeOccluded ? 'Control' : 'Shift'
        const expected = await rayOracle(
          page,
          rectangle,
          includeOccluded,
          eligibleUIDs,
        )
        for (const uid of expected) expectedSelection.add(uid)

        await page.keyboard.down(modifier)
        await page.mouse.move(
          canvas.x + rectangle.left,
          canvas.y + rectangle.top,
        )
        await page.mouse.down()
        await page.mouse.move(
          canvas.x + rectangle.right,
          canvas.y + rectangle.bottom,
          { steps: 6 },
        )
        await expect
          .poll(() => previewUIDs(preview))
          .toEqual([...expected].sort())
        await finishModifierBox(page, [modifier])
        await expect
          .poll(async () =>
            page.evaluate(() =>
              window.__TEST__?.snapshot().selectedPieceIDs.slice().sort(),
            ),
          )
          .toEqual([...expectedSelection].sort())
      }

      const clickPoint = points[0]
      if (!clickPoint) throw new Error('No ray-pick click target')
      const nudge = { x: clickPoint.x + 2, y: clickPoint.y + 2 }
      const clickUID = await page.evaluate(
        (point) => window.__TEST__?.raycastPieceUIDsAt(point, false)[0] ?? null,
        nudge,
      )
      if (!clickUID) throw new Error('No ray-pick result for modifier click')
      await page.keyboard.down('Shift')
      await page.mouse.move(canvas.x + clickPoint.x, canvas.y + clickPoint.y)
      await page.mouse.down()
      await page.mouse.move(canvas.x + nudge.x, canvas.y + nudge.y)
      await page.mouse.up()
      await page.keyboard.up('Shift')
      expectedSelection.delete(clickUID)
      await expect
        .poll(async () =>
          page.evaluate(() =>
            window.__TEST__?.snapshot().selectedPieceIDs.slice().sort(),
          ),
        )
        .toEqual([...expectedSelection].sort())
    })
  })
}

// Drawn instances are kept in mount order, so an edit used to mix up which
// piece each one belonged to.
test('box selection still matches the drawn pieces after an edit', async ({
  page,
}) => {
  test.setTimeout(240_000)
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  await setCameraMode(page, 'Free camera')
  await setPen(page, 'select', 1)
  await waitForStillMap(page)
  const target = await page.evaluate(() => {
    const test = window.__TEST__
    for (const uid of test?.selectionEligibleUIDs() ?? []) {
      const point = test?.screenPosOfPiece(uid)
      if (!point || point.x < 300 || point.x > 900) continue
      if (test?.raycastPieceUIDsAt(point, false)[0] === uid) {
        return { uid, point }
      }
    }
    return null
  })
  if (!target) throw new Error('No visible piece to delete')
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('The 3D canvas is not visible')
  await page.mouse.click(canvas.x + target.point.x, canvas.y + target.point.y)
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toContain(target.uid)
  const countBefore = await page.evaluate(
    () => window.__TEST__?.snapshot().pieceCount ?? 0,
  )
  await page.keyboard.press('Delete')
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
    .toBeLessThan(countBefore)
  await page.keyboard.press('Control+z')
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().pieceCount))
    .toBe(countBefore)
  await waitForStillMap(page)
  const eligibleUIDs = await page.evaluate(
    () => window.__TEST__?.selectionEligibleUIDs() ?? [],
  )
  const preview = page
    .getByTestId('box-selection-overlay')
    .locator('[data-preview-piece-uid]')
  const rectangle = {
    left: Math.round(target.point.x) - 45,
    top: Math.round(target.point.y) - 30,
    right: Math.round(target.point.x) + 45,
    bottom: Math.round(target.point.y) + 30,
  }
  for (const [modifier, includeOccluded] of [
    ['Shift', false],
    ['Control', true],
  ] as const) {
    const expected = await rayOracle(
      page,
      rectangle,
      includeOccluded,
      eligibleUIDs,
    )
    expect(expected.length).toBeGreaterThan(1)
    await page.keyboard.down(modifier)
    await page.mouse.move(canvas.x + rectangle.left, canvas.y + rectangle.top)
    await page.mouse.down()
    await page.mouse.move(
      canvas.x + rectangle.right,
      canvas.y + rectangle.bottom,
      { steps: 6 },
    )
    await expect.poll(() => previewUIDs(preview)).toEqual(expected)
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await page.keyboard.up(modifier)
  }
})

for (const mode of ["Bird's eye", 'Free camera'] as const) {
  test(`Shift-drag box selection works in ${mode}`, async ({ page }) => {
    await page.goto(MAP_URL)
    await waitForAppReady(page)
    await viewFromAbove(page)
    await setCameraMode(page, mode)

    const targetUIDs = await Promise.all([
      findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 }),
      findPieceUid(page, { inventoryID: 'g1', q: 2, r: 2 }),
      findPieceUid(page, { inventoryID: 'g1', q: 4, r: 2 }),
    ])
    const existingUID = await findPieceUid(page, {
      inventoryID: 's1',
      q: 2,
      r: 5,
    })
    const toggleUID = await findPieceUid(page, {
      inventoryID: 'r1',
      q: 0,
      r: 5,
    })

    await setPen(page, 'select', 1)
    const existingPoint = await screenPoint(page, existingUID)
    const canvas = await page.locator('canvas').first().boundingBox()
    if (!canvas || !existingPoint) {
      throw new Error('The existing selection target is not on screen')
    }
    await page.mouse.click(
      canvas.x + existingPoint.x,
      canvas.y + existingPoint.y,
    )
    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toEqual([existingUID])

    await setPen(page, 'gn', 1, undefined, true)
    const points = await Promise.all(
      targetUIDs.map((uid) => screenPoint(page, uid)),
    )
    if (points.some((point) => !point)) {
      throw new Error('A box-selection target is not on screen')
    }
    const definedPoints = points.filter(
      (point): point is { x: number; y: number } => point !== null,
    )
    const start = {
      x: Math.max(1, Math.min(...definedPoints.map(({ x }) => x)) - 16),
      y: Math.max(1, Math.min(...definedPoints.map(({ y }) => y)) - 16),
    }
    const end = {
      x: Math.min(
        canvas.width - 1,
        Math.max(...definedPoints.map(({ x }) => x)) + 16,
      ),
      y: Math.min(
        canvas.height - 1,
        Math.max(...definedPoints.map(({ y }) => y)) + 16,
      ),
    }
    const cameraBefore = await page.evaluate(() =>
      JSON.stringify(window.__TEST__?.cameraPose()),
    )
    const piecesBefore = await page.evaluate(() =>
      JSON.stringify(window.__TEST__?.listPieces()),
    )
    const undoButton = page.locator('button[aria-label^="Undo ("]').first()
    const undoBefore = await undoButton.getAttribute('aria-label')

    await dragBox(page, start, end)
    const overlay = page.getByTestId('box-selection-overlay')
    await expect(overlay).toHaveAttribute('data-state', 'selecting')
    const preview = overlay.locator('[data-preview-piece-uid]')
    await expect(preview).toHaveCount(3)
    await finishBox(page)

    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toEqual([existingUID, ...targetUIDs])
    expect(await page.evaluate(() => window.__TEST__?.snapshot().penMode)).toBe(
      'gn',
    )
    expect(
      await page.evaluate(() => JSON.stringify(window.__TEST__?.cameraPose())),
    ).toBe(cameraBefore)
    expect(
      await page.evaluate(() => JSON.stringify(window.__TEST__?.listPieces())),
    ).toBe(piecesBefore)
    expect(await undoButton.getAttribute('aria-label')).toBe(undoBefore)

    // A selected-piece press is arbitrated as a box gesture, not a move.
    const selectedPoint = await screenPoint(page, targetUIDs[0])
    if (!selectedPoint) throw new Error('The selected piece is not on screen')
    const selectedPiecesBefore = await page.evaluate(() =>
      JSON.stringify(window.__TEST__?.listPieces()),
    )
    await dragBox(page, selectedPoint, {
      x: selectedPoint.x + 8,
      y: selectedPoint.y + 8,
    })
    await finishBox(page)
    expect(
      await page.evaluate(() => JSON.stringify(window.__TEST__?.listPieces())),
    ).toBe(selectedPiecesBefore)

    // Escape cancels an active rectangle without changing selection.
    const selectionBeforeCancel = await page.evaluate(
      () => window.__TEST__?.snapshot().selectedPieceIDs,
    )
    await dragBox(
      page,
      { x: Math.max(1, start.x - 20), y: Math.max(1, start.y - 20) },
      end,
    )
    await expect(preview).toHaveCount(3)
    await page.keyboard.press('Escape')
    await finishBox(page)
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    ).toEqual(selectionBeforeCancel)
    await expect(page.getByTestId('box-selection-overlay')).toHaveCSS(
      'display',
      'none',
    )

    // A secondary mouse button can be reported on pointermove without a
    // second pointerdown; cancel rather than committing the in-progress box.
    await page.evaluate(() => {
      const target = document.querySelector('canvas')
      if (!target) throw new Error('The 3D canvas is not visible')
      window.addEventListener(
        'pointerdown',
        (event) => {
          target.dataset.boxSelectionPointerId = String(event.pointerId)
        },
        { capture: true, once: true },
      )
    })
    await dragBox(page, start, end)
    await expect(overlay).toHaveAttribute('data-state', 'selecting')
    await page.evaluate(
      ({ x, y }) => {
        const target = document.querySelector('canvas')
        if (!target) throw new Error('The 3D canvas is not visible')
        const pointerId = Number(target.dataset.boxSelectionPointerId)
        target.dispatchEvent(
          new PointerEvent('pointermove', {
            bubbles: true,
            pointerId,
            pointerType: 'mouse',
            buttons: 3,
            clientX: x,
            clientY: y,
          }),
        )
      },
      { x: canvas.x + end.x, y: canvas.y + end.y },
    )
    await expect(overlay).toHaveCSS('display', 'none')
    await page.mouse.up()
    await page.keyboard.up('Shift')
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    ).toEqual(selectionBeforeCancel)

    // Shift-click adds and removes one exact picked piece.
    await setPen(page, 'select', 1, undefined, true)
    const togglePoint = await screenPoint(page, toggleUID)
    if (!togglePoint) throw new Error('The Shift-click target is not on screen')
    await shiftClick(page, canvas.x + togglePoint.x, canvas.y + togglePoint.y)
    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .toContain(toggleUID)
    await shiftClick(page, canvas.x + togglePoint.x, canvas.y + togglePoint.y)
    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      )
      .not.toContain(toggleUID)

    await page.keyboard.press('Shift+s')
    await expect
      .poll(async () =>
        page.evaluate(() => window.__TEST__?.snapshot().activeMode),
      )
      .toBe('sl')
  })
}

test('Ctrl/Cmd X-ray box selection wins over Shift and leaves modifier clicks and undo intact', async ({
  page,
}) => {
  await page.goto(MAP_URL)
  await waitForAppReady(page)
  await setPen(page, 'gn', 1)

  const targetUIDs = await Promise.all([
    findPieceUid(page, { inventoryID: 'g1', q: 0, r: 2 }),
    findPieceUid(page, { inventoryID: 'g1', q: 2, r: 2 }),
    findPieceUid(page, { inventoryID: 'g1', q: 4, r: 2 }),
  ])
  const points = await Promise.all(
    targetUIDs.map((uid) => screenPoint(page, uid)),
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas || points.some((point) => !point)) {
    throw new Error('An X-ray box-selection target is not on screen')
  }
  const definedPoints = points.filter(
    (point): point is { x: number; y: number } => point !== null,
  )
  const start = {
    x: Math.max(1, Math.min(...definedPoints.map(({ x }) => x)) - 16),
    y: Math.max(1, Math.min(...definedPoints.map(({ y }) => y)) - 16),
  }
  const end = {
    x: Math.min(
      canvas.width - 1,
      Math.max(...definedPoints.map(({ x }) => x)) + 16,
    ),
    y: Math.min(
      canvas.height - 1,
      Math.max(...definedPoints.map(({ y }) => y)) + 16,
    ),
  }

  await modifierDragBox(page, ['Control', 'Shift'], start, end)
  const overlay = page.getByTestId('box-selection-overlay')
  await expect(overlay).toHaveAttribute('data-mode', 'xray')
  await expect(overlay.locator('[data-box-selection-rectangle]')).toHaveCSS(
    'border-style',
    'dashed',
  )
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toEqual(targetUIDs)

  const togglePoint = points[0]
  if (!togglePoint)
    throw new Error('The modifier-click target is not on screen')
  await page.keyboard.down('Control')
  await page.mouse.click(canvas.x + togglePoint.x, canvas.y + togglePoint.y)
  await page.keyboard.up('Control')
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toEqual(targetUIDs.slice(1))

  await page.keyboard.down('Control')
  await page.mouse.click(canvas.x + togglePoint.x, canvas.y + togglePoint.y)
  await page.keyboard.up('Control')
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toEqual(expect.arrayContaining(targetUIDs))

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
  await page.keyboard.press('Control+z')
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
    .toBe(false)
})

test('Shift preview excludes buried land while X-ray preview and commit include it', async ({
  page,
}) => {
  await page.goto(STACKED_MAP_URL)
  await waitForAppReady(page)
  await setCameraMode(page, 'Free camera')
  await setViewingLevel(page, 2)
  const buriedUID = await findPieceUid(page, {
    inventoryID: Pieces.glyphPower,
    q: 2,
    r: 2,
    altitude: 1,
  })
  const topUID = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 2,
    r: 2,
    altitude: 1,
  })
  await setPen(page, 'select', 1)

  const topPoint = await screenPoint(page, topUID)
  if (!topPoint) throw new Error('The top of the stack is not on screen')
  const overlay = page.getByTestId('box-selection-overlay')
  const preview = overlay.locator('[data-preview-piece-uid]')

  await boxAt(page, topPoint, ['Shift'])
  await expect(overlay).toHaveAttribute('data-mode', 'shift')
  await expect(preview).toHaveCount(1)
  await expect(preview).toHaveAttribute('data-preview-piece-uid', topUID)
  await finishModifierBox(page, ['Shift'])
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toEqual([topUID])

  await boxAt(page, topPoint, ['Control'])
  await expect(overlay).toHaveAttribute('data-mode', 'xray')
  await expect
    .poll(() => previewUIDs(preview))
    .toEqual(expect.arrayContaining([buriedUID, topUID]))
  await finishModifierBox(page, ['Control'])
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toEqual(expect.arrayContaining([topUID, buriedUID]))
})

test('a covered piece with a visible cap is selected by both Shift and X-ray', async ({
  page,
}) => {
  await page.goto(EXPOSED_COVE_URL)
  await waitForAppReady(page)
  await setCameraMode(page, 'Free camera')
  await setViewingLevel(page, 2)
  const waterUID = await findPieceUid(page, {
    inventoryID: 'w1',
    q: 0,
    r: 0,
  })
  const pose = await page.evaluate(() => window.__TEST__?.cameraPose())
  if (!pose) throw new Error('No camera pose')
  const [targetX, targetY, targetZ] = pose.target
  const position: [number, number, number] = [
    targetX - 3.6,
    targetY + 1.5,
    targetZ + 2.6,
  ]
  await page.evaluate(
    ({ position, target }) => window.__TEST__?.setCamera(position, target),
    {
      position,
      target: pose.target,
    },
  )
  await waitForAppReady(page)
  await setPen(page, 'select', 1)

  const waterPoint = await visibleWaterEdgePoint(page)
  const overlay = page.getByTestId('box-selection-overlay')
  const preview = overlay.locator('[data-preview-piece-uid]')

  await boxAt(page, waterPoint, ['Shift'])
  await expect.poll(() => previewUIDs(preview)).toContain(waterUID)
  await finishModifierBox(page, ['Shift'])
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toContain(waterUID)

  await boxAt(page, waterPoint, ['Control'])
  await expect(overlay).toHaveAttribute('data-mode', 'xray')
  await expect.poll(() => previewUIDs(preview)).toContain(waterUID)
  await finishModifierBox(page, ['Control'])
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toContain(waterUID)
})
