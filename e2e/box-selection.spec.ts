import { openSettingsTab } from './settings'
import {
  expect,
  findPieceUid,
  mapUrl,
  setPen,
  test,
  waitForAppReady,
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

async function setCameraMode(page: Page, mode: "Bird's eye" | 'Free camera') {
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: mode }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
}

async function screenPoint(page: Page, uid: string) {
  return page.evaluate(
    (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
    uid,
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

for (const mode of ["Bird's eye", 'Free camera'] as const) {
  test(`Shift-drag box selection works in ${mode}`, async ({ page }) => {
    await page.goto(MAP_URL)
    await waitForAppReady(page)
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
        page.evaluate(() => window.__TEST__?.snapshot().penMode),
      )
      .toBe('sl')
  })
}
