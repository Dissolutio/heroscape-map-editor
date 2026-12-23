import { openSettingsTab } from './settings'
import {
  clickPiece,
  dragPiece,
  expect,
  findPieceUid,
  pickFromMenu,
  FIXTURE_URL,
  mapUrl,
  setPen,
  test,
  waitForAppReady,
  waitForPopupsClosed,
} from './fixtures'
import { FIXTURE_HEX_MAP } from './fixture-map'

const snapshot = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__TEST__?.snapshot())

async function waitForGraphicsTierReady(
  page: import('@playwright/test').Page,
  tier: 'low' | 'medium' | 'high',
) {
  await page.waitForFunction(
    (expectedTier) =>
      window.__TEST__?.isGraphicsTierReady(expectedTier) === true,
    tier,
  )
  await waitForAppReady(page)
}

async function setBirdsEyeAtLevel(
  page: import('@playwright/test').Page,
  level: number,
) {
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: "Bird's eye" }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
  let currentLevel =
    (await page.evaluate(() => window.__TEST__?.snapshot().viewingLevel)) ?? 0
  while (currentLevel !== level) {
    const nextLevel = currentLevel < level ? currentLevel + 1 : currentLevel - 1
    await page.keyboard.press(currentLevel < level ? 'PageUp' : 'PageDown')
    await expect
      .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
      .toBe(nextLevel)
    currentLevel = nextLevel
  }
}

async function rightClickCanvasPoint(
  page: import('@playwright/test').Page,
  point: { x: number; y: number },
) {
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('The 3D canvas is not visible')
  await page.mouse.click(canvas.x + point.x, canvas.y + point.y, {
    button: 'right',
  })
}

async function rightClickPiece(
  page: import('@playwright/test').Page,
  uid: string,
) {
  await waitForAppReady(page)
  const point = await page.evaluate(
    (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
    uid,
  )
  if (!point) throw new Error(`Piece ${uid} is not on screen`)
  await rightClickCanvasPoint(page, point)
}

async function chooseAction(
  page: import('@playwright/test').Page,
  label: string,
) {
  await expect(
    page.getByRole('menu', { name: 'Piece selection actions' }),
  ).toBeVisible()
  await page.mouse.move(0, 0)
  await page.getByRole('menuitem', { name: label, exact: true }).click()
  await waitForPopupsClosed(page)
}

test('right-click selection actions work in every graphics tier', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await setPen(page, 'gn', 1)

  const grass = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  const emptyPoint = await page.evaluate(
    () => window.__TEST__?.screenPosOfHex({ q: 0, r: 0, altitude: 0 }) ?? null,
  )
  if (!emptyPoint) throw new Error('Fixture empty ground is not on screen')
  await openSettingsTab(page, '3D View')
  const graphics = page.getByTestId('graphics-tier-select')
  const tiers = [
    { value: 'low', label: 'Low (classic look)' },
    { value: 'medium', label: 'Medium (diffuse textures)' },
    { value: 'high', label: 'High (PBR textures)' },
  ] as const

  for (const [index, tier] of tiers.entries()) {
    if (index > 0) {
      await graphics.click()
      await pickFromMenu(page, tier.label)
    }
    await waitForGraphicsTierReady(page, tier.value)
    await rightClickPiece(page, grass)
    await expect(
      page.getByRole('menu', { name: 'Piece selection actions' }),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await waitForPopupsClosed(page)
    await expect(
      page.getByRole('menu', { name: 'Piece selection actions' }),
    ).toBeHidden()
  }

  await rightClickPiece(page, grass)
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([grass])
  await page.keyboard.press('Escape')
  await waitForPopupsClosed(page)
  await setPen(page, 'select', 1)

  const pieces = await page.evaluate(() => window.__TEST__?.listPieces() ?? [])
  const grassIDs = pieces
    .filter((piece) => piece.inventoryID === 'g1')
    .map((piece) => piece.uid)
  const sand = pieces.find((piece) => piece.inventoryID === 's1')?.uid
  const rock = pieces.find((piece) => piece.inventoryID === 'r1')?.uid
  if (!sand || !rock) throw new Error('Fixture is missing its sand or rock')

  await rightClickPiece(page, grass)
  const canvasBounds = await page.locator('canvas').first().boundingBox()
  if (!canvasBounds) throw new Error('The 3D canvas is not visible')
  await page.mouse.click(
    canvasBounds.x + emptyPoint.x,
    canvasBounds.y + emptyPoint.y,
  )
  await expect(
    page.getByRole('menu', { name: 'Piece selection actions' }),
  ).toBeHidden()
  await waitForPopupsClosed(page)

  await rightClickPiece(page, grass)
  await expect(
    page.getByRole('menu', { name: 'Piece selection actions' }),
  ).toBeVisible()
  await page.keyboard.press('ArrowDown')
  await expect(
    page.getByRole('menuitem', { name: 'Select same type' }),
  ).toBeFocused()
  await page.keyboard.press('Enter')
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual(grassIDs)
  await expect(
    page.getByRole('menu', { name: 'Piece selection actions' }),
  ).toBeHidden()

  await rightClickPiece(page, grass)
  await page.evaluate(async () => {
    const pose = window.__TEST__?.cameraPose()
    if (!pose) return
    await window.__TEST__?.setCamera(
      [pose.position[0] + 0.1, pose.position[1], pose.position[2]],
      pose.target,
    )
  })
  await expect(
    page.getByRole('menu', { name: 'Piece selection actions' }),
  ).toBeHidden()
  await waitForAppReady(page)
  await clickPiece(page, grass)

  await rightClickPiece(page, grass)
  await chooseAction(page, 'Select same type')
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual(grassIDs)

  await rightClickPiece(page, grass)
  await chooseAction(page, 'Select connected')
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toHaveLength(pieces.length)

  await clickPiece(page, sand)
  await rightClickPiece(page, sand)
  await chooseAction(page, 'Select same level')
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual(expect.arrayContaining([...grassIDs, sand]))
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .not.toContain(rock)

  await rightClickCanvasPoint(page, emptyPoint)
  await chooseAction(page, 'Invert selection')
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([rock])

  const before = await page.evaluate(
    () => window.__TEST__?.cameraPose() ?? null,
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('The 3D canvas is not visible')
  await page.mouse.move(canvas.x + emptyPoint.x, canvas.y + emptyPoint.y)
  await page.mouse.down({ button: 'right' })
  for (let step = 1; step <= 8; step += 1) {
    await page.mouse.move(
      canvas.x + emptyPoint.x + step * 10,
      canvas.y + emptyPoint.y - step * 5,
    )
  }
  await page.mouse.up({ button: 'right' })
  await waitForAppReady(page)

  await expect(
    page.getByRole('menu', { name: 'Piece selection actions' }),
  ).toBeHidden()
  const after = await page.evaluate(() => window.__TEST__?.cameraPose() ?? null)
  expect(after).not.toEqual(before)
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([rock])
})

test('a right-button camera drag does not select the piece under release', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)

  const grass = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })

  const sand = await findPieceUid(page, { inventoryID: 's1' })
  await clickPiece(page, sand)
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([sand])

  const point = await page.evaluate(
    (uid) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
    grass,
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!point || !canvas) throw new Error('Grass is not on screen')

  await page.mouse.move(canvas.x + point.x, canvas.y + point.y)
  await page.mouse.down({ button: 'right' })
  await page.mouse.move(canvas.x + point.x + 8, canvas.y + point.y)
  await page.mouse.up({ button: 'right' })
  await waitForAppReady(page)

  await expect(
    page.getByRole('menu', { name: 'Piece selection actions' }),
  ).toBeHidden()
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([sand])
})

test('selecting everything on top moves a three-piece stack in one undo', async ({
  page,
}) => {
  const map = {
    ...FIXTURE_HEX_MAP,
    id: 'e2e-select-everything-on-top',
    name: 'E2E Select Everything on Top',
    width: 8,
    length: 8,
  }
  await page.goto(mapUrl(map, ['0~0~2~0~g1', '1~0~2~0~g1', '2~0~2~0~g1']))
  await waitForAppReady(page)
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
    .toBe(3)
  await setBirdsEyeAtLevel(page, 1)
  await setPen(page, 'select', 0)
  const stack = await Promise.all(
    [0, 1, 2].map((altitude) =>
      findPieceUid(page, {
        inventoryID: 'g1',
        q: 0,
        r: 2,
        altitude,
      }),
    ),
  )
  const before = await page.evaluate(() => window.__TEST__?.listPieces())
  const undo = page.getByRole('button', { name: /^Undo \(/ })
  const undoCount = async () =>
    Number((await undo.getAttribute('aria-label'))?.match(/\d+/)?.[0])
  const originalUndoCount = await undoCount()

  await clickPiece(page, stack[0])
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual([stack[0]])
  await rightClickPiece(page, stack[0])
  await chooseAction(page, 'Select with everything on top')
  await expect
    .poll(async () => (await snapshot(page))?.selectedPieceIDs)
    .toEqual(stack)
  expect(await undoCount()).toBe(originalUndoCount)

  await dragPiece(page, stack[0], { q: 1, r: 1, altitude: 0 })
  await expect
    .poll(async () => {
      const after = await page.evaluate(() => window.__TEST__?.listPieces())
      return stack.map(
        (uid) => after?.find((candidate) => candidate.uid === uid)?.pieceCoords,
      )
    })
    .toEqual(stack.map(() => ({ q: 1, r: 1, s: -2 })))
  expect(await undoCount()).toBe(originalUndoCount + 1)

  await undo.click()
  await expect
    .poll(async () => {
      const after = await page.evaluate(() => window.__TEST__?.listPieces())
      return stack.map((uid) =>
        after?.find((candidate) => candidate.uid === uid),
      )
    })
    .toEqual(
      stack.map((uid) => before?.find((candidate) => candidate.uid === uid)),
    )
})
