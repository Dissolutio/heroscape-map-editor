import type { Page } from '@playwright/test'
import { mapTableHexes } from '../src/data/fitMapToPieces'
import type { E2EDragSnapshot } from '../src/e2e/types'
import { getBoardHex3DCoords } from '../src/utils/map-utils'
import { genBoardHexID } from '../src/utils/map-utils'
import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  clickPiece,
  expect,
  findPieceUid,
  mapUrl,
  test,
  waitForStillCamera,
  waitForStillMap,
} from './fixtures'
import { openSettingsTab } from './settings'

/**
 * Holding a dragged piece at the screen edge must move the real camera while
 * the finger is held, and nothing on drop. The camera controls are off during
 * a drag, so a pose they were told to go to proves nothing: this follows where
 * another piece is drawn on screen.
 */
test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
})

for (const shape of ['infinite', 'rectangle'] as const) {
  for (const mode of ["Bird's eye", 'Free camera'] as const) {
    test(`${mode}: the map moves during an edge hold, not on drop (${shape})`, async ({
      page,
    }) => {
      const rock = { q: 4, r: 9, s: -13 }
      const landmark = { q: 5, r: 10, s: -15 }
      await page.goto(
        mapUrl(
          {
            ...FIXTURE_HEX_MAP,
            id: `edge-pan-${shape}`,
            shape,
            width: 20,
            length: 20,
          },
          [`0~${landmark.q}~${landmark.r}~0~g1`, `0~${rock.q}~${rock.r}~0~r1`],
        ),
      )
      await waitForStillMap(page)
      await unlockCamera(page)
      const settings = await openSettingsTab(page, '3D View')
      await settings.getByRole('combobox', { name: 'Camera mode' }).click()
      await page.getByRole('option', { name: mode }).click()
      await settings.getByRole('button', { name: 'Close settings' }).click()
      const { x, z } = getBoardHex3DCoords({ ...landmark, altitude: 0 })
      await page.evaluate(
        ({ x, z, isBirdsEye }) =>
          window.__TEST__?.setCamera(
            isBirdsEye ? [x, 40, z] : [x, 30, z + 12],
            [x, 0, z],
          ),
        { x, z, isBirdsEye: mode === "Bird's eye" },
      )
      await waitForStillCamera(page)
      await waitForStillMap(page)
      const rockUID = await findPieceUid(page, { inventoryID: 'r1' })
      const landmarkUID = await findPieceUid(page, { inventoryID: 'g1' })
      await clickPiece(page, rockUID)
      await waitForStillMap(page)

      const screenPos = (uid: string) =>
        page.evaluate((id) => window.__TEST__?.screenPosOfPiece(id), uid)
      const drag = () =>
        page.evaluate(() => window.__TEST__?.snapshot().drag ?? null)
      const origin = await screenPos(rockUID)
      const canvas = await page.locator('canvas').first().boundingBox()
      if (!origin || !canvas) throw new Error('The rock is not on screen')
      const start = { x: canvas.x + origin.x, y: canvas.y + origin.y }

      const cdp = await page.context().newCDPSession(page)
      const touch = (
        type: 'touchStart' | 'touchMove' | 'touchEnd',
        point?: { x: number; y: number },
      ) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: point ? [{ ...point, id: 1 }] : [],
        })
      await touch('touchStart', start)
      await touch('touchMove', { x: start.x + 12, y: start.y })
      await expect.poll(async () => (await drag())?.state).toBe('dragging')

      // Hold at the right edge: the landmark slides left, step by step.
      const height = canvas.y + canvas.height / 2
      await touch('touchMove', { x: 388, y: height })
      const seen = await page.evaluate(
        (uid) =>
          new Promise<number[]>((resolve) => {
            const xs: number[] = []
            const end = performance.now() + 4000
            const sample = () => {
              const x = window.__TEST__?.screenPosOfPiece(uid)?.x
              if (x !== undefined && x !== xs[xs.length - 1]) xs.push(x)
              // A fixed map stops when its edge reaches the middle
              if (xs.length >= 5 || performance.now() > end) resolve(xs)
              else requestAnimationFrame(sample)
            }
            sample()
          }),
        landmarkUID,
      )
      expect(seen.length).toBeGreaterThanOrEqual(3)
      expect(seen).toEqual([...seen].sort((a, b) => b - a))

      // Back to the middle, so the hold has ended before the drop.
      await touch('touchMove', { x: 100, y: height + 90 })
      await waitForStillMap(page)
      const held = await drag()
      const camera = () => page.evaluate(() => window.__TEST__?.cameraPose())
      const cameraBeforeDrop = await camera()
      expect(held?.targetStatus).toBe('ok')

      await touch('touchEnd')
      await expect.poll(drag).toBeNull()
      await expect
        .poll(() =>
          page.evaluate(
            (uid) =>
              window.__TEST__?.listPieces().find((piece) => piece.uid === uid)
                ?.pieceCoords,
            rockUID,
          ),
        )
        .toEqual({
          q: held?.targetHex?.q,
          r: held?.targetHex?.r,
          s: held?.targetHex?.s,
        })
      await waitForStillMap(page)
      expect(await camera()).toEqual(cameraBeforeDrop)
      await cdp.detach()
    })
  }
}

async function startFixedBorderDrag(
  page: Page,
  mode: "Bird's eye" | 'Free camera',
  unlock = true,
) {
  await page.addInitScript(() => {
    const calls: (number | number[])[] = []
    Object.defineProperty(window, '__vibrationCalls', { value: calls })
    Object.defineProperty(navigator, 'vibrate', {
      configurable: true,
      value: (pattern: number | number[]) => {
        calls.push(pattern)
        return true
      },
    })
  })
  await page.goto(
    mapUrl(
      {
        ...FIXTURE_HEX_MAP,
        id: `border-drag-${mode}`,
        shape: 'rectangle',
        width: 20,
        length: 20,
      },
      ['0~5~10~0~g1', '0~4~9~0~r1'],
    ),
  )
  await waitForStillMap(page)
  if (unlock) await unlockCamera(page)
  else
    await expect(
      page.getByRole('button', { name: 'Unlock camera' }),
    ).toBeVisible()
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: mode }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  const uid = await findPieceUid(page, { inventoryID: 'r1' })
  const general = await openSettingsTab(page, 'General')
  await expect(
    general.getByRole('checkbox', { name: 'Vibration' }),
  ).toBeVisible()
  await general.getByRole('tab', { name: '3D View' }).click()
  await general.getByRole('button', { name: 'Close settings' }).click()
  await clickPiece(page, uid)
  await waitForStillCamera(page)
  await waitForStillMap(page)
  const { x, z } = getBoardHex3DCoords({ q: 5, r: 10, s: -15, altitude: 0 })
  await page.evaluate(
    ({ x, z, isBirdsEye }) =>
      window.__TEST__?.setCamera(isBirdsEye ? [x, 40, z] : [x, 30, z + 12], [
        x,
        0,
        z,
      ]),
    { x, z, isBirdsEye: mode === "Bird's eye" },
  )
  await waitForStillCamera(page)
  await waitForStillMap(page)
  const origin = await page.evaluate(
    (id) => window.__TEST__?.screenPosOfPiece(id),
    uid,
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!origin || !canvas) throw new Error('The rock is not on screen')
  const cdp = await page.context().newCDPSession(page)
  const touch = (
    type: 'touchStart' | 'touchMove' | 'touchEnd',
    point?: { x: number; y: number },
  ) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: point ? [{ ...point, id: 1 }] : [],
    })
  const start = { x: canvas.x + origin.x, y: canvas.y + origin.y }
  await touch('touchStart', start)
  await touch('touchMove', { x: start.x + 12, y: start.y })
  const drag = () =>
    page.evaluate(() => window.__TEST__?.snapshot().drag ?? null)
  await expect.poll(drag).toMatchObject({ state: 'dragging' })
  return {
    uid,
    canvas,
    touch,
    drag,
    cdp,
    edgePoint: { x: 388, y: canvas.y + canvas.height / 2 },
    camera: () => page.evaluate(() => window.__TEST__?.cameraPose()),
  }
}

async function unlockCamera(page: Page) {
  const unlock = page.getByRole('button', { name: 'Unlock camera' })
  if (!(await unlock.isVisible())) return
  await unlock.click()
  await page.keyboard.press('Escape')
}

function getDropCoords(
  initial: { q: number; r: number; s: number },
  drag: E2EDragSnapshot,
) {
  if (!drag.startHex || !drag.grabbedHex) {
    throw new Error('The drag has no fitting target')
  }
  return {
    q: initial.q + drag.grabbedHex.q - drag.startHex.q,
    r: initial.r + drag.grabbedHex.r - drag.startHex.r,
    s: initial.s + drag.grabbedHex.s - drag.startHex.s || 0,
  }
}

for (const mode of ["Bird's eye", 'Free camera'] as const) {
  test(`${mode}: locked edge panning yields slowly and returns on drop`, async ({
    page,
  }) => {
    const { uid, touch, drag, cdp, edgePoint, camera } =
      await startFixedBorderDrag(page, mode, false)
    const initialCoords = await page.evaluate(
      (id) =>
        window.__TEST__?.listPieces().find((piece) => piece.uid === id)
          ?.pieceCoords,
      uid,
    )
    const initialCamera = await camera()
    const landmarkUID = await findPieceUid(page, { inventoryID: 'g1' })
    await touch('touchMove', edgePoint)
    await expect(page.locator('html')).toHaveAttribute(
      'data-camera-resistance-edge',
      /right/,
    )
    const before = await page.evaluate(
      (id) => window.__TEST__?.screenPosOfPiece(id)?.x,
      landmarkUID,
    )
    await expect
      .poll(() =>
        page.evaluate(
          (id) => window.__TEST__?.screenPosOfPiece(id)?.x,
          landmarkUID,
        ),
      )
      .not.toBe(before)
    const held = await drag()
    if (!held || !initialCoords || !initialCamera) {
      throw new Error('The resisted drag did not produce a camera pose')
    }
    const expectedCoords = getDropCoords(initialCoords, held)
    await touch('touchEnd')
    await expect.poll(drag).toBeNull()
    await expect
      .poll(() =>
        page.evaluate((id) => {
          const coords = window.__TEST__
            ?.listPieces()
            .find((piece) => piece.uid === id)?.pieceCoords
          return coords ? { ...coords, s: coords.s || 0 } : coords
        }, uid),
      )
      .toEqual(expectedCoords)
    await waitForStillMap(page)
    await expect.poll(camera).toEqual(initialCamera)
    await expect(page.locator('html')).not.toHaveAttribute(
      'data-camera-resistance-edge',
      /.+/,
    )
    await cdp.detach()
  })

  test(`${mode}: a fixed-map drag can return inside after reaching the border`, async ({
    page,
  }) => {
    const { uid, canvas, touch, drag, cdp, edgePoint } =
      await startFixedBorderDrag(page, mode)
    const initialCoords = await page.evaluate(
      (id) =>
        window.__TEST__?.listPieces().find((piece) => piece.uid === id)
          ?.pieceCoords,
      uid,
    )
    if (!initialCoords) throw new Error('The rock is missing from the map')
    await touch('touchMove', edgePoint)
    await expect.poll(async () => (await drag())?.targetHex).not.toBeNull()
    const vibrationCalls = () =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __vibrationCalls?: (number | number[])[]
            }
          ).__vibrationCalls ?? [],
      )
    const borderBumps = async () =>
      (await vibrationCalls()).filter((call) => call === 12).length
    // the bump comes when the pan reaches the border, some frames from now
    await expect.poll(borderBumps).toBe(1)
    await touch('touchMove', { x: edgePoint.x - 2, y: edgePoint.y })
    await waitForStillCamera(page)
    const heldAtBorder = await drag()
    expect(heldAtBorder?.state).toBe('dragging')
    expect(heldAtBorder?.targetHex).not.toBeNull()
    expect((await vibrationCalls()).filter((call) => call === 12)).toHaveLength(
      1,
    )

    // Table left of the middle: the pan stops with the border at the middle,
    // and a piece drawn near the start can be off screen by then.
    const moveInside = () =>
      touch('touchMove', {
        x: canvas.x + canvas.width / 4,
        y: canvas.y + canvas.height / 2,
      })
    await moveInside()
    await expect.poll(drag).toMatchObject({
      state: 'dragging',
      targetStatus: 'ok',
    })
    await touch('touchMove', edgePoint)
    await waitForStillCamera(page)
    await expect.poll(async () => (await drag())?.targetHex).not.toBeNull()
    expect((await vibrationCalls()).filter((call) => call === 12)).toHaveLength(
      2,
    )
    const secondBorderTarget = await drag()
    await moveInside()
    await expect
      .poll(async () => (await drag())?.grabbedHex)
      .not.toEqual(secondBorderTarget?.grabbedHex)
    const insideTarget = await drag()
    if (!insideTarget) throw new Error('The drag has no target')
    if (!insideTarget.grabbedHex) {
      throw new Error('The inside target is missing')
    }
    await touch('touchEnd')
    await expect.poll(drag).toBeNull()
    const finalCoords = await page.evaluate(
      (id) =>
        window.__TEST__?.listPieces().find((piece) => piece.uid === id)
          ?.pieceCoords,
      uid,
    )
    expect(finalCoords).toBeDefined()
    expect(finalCoords).not.toEqual(initialCoords)
    const tableHexes = mapTableHexes({
      ...FIXTURE_HEX_MAP,
      shape: 'rectangle',
      width: 20,
      length: 20,
    })
    expect(
      tableHexes.has(genBoardHexID({ ...finalCoords!, altitude: 0 })),
    ).toBe(true)
    await cdp.detach()
  })

  test(`${mode}: dropping past a fixed-map border places at the last fitting spot and one undo restores it`, async ({
    page,
  }) => {
    const { uid, touch, drag, cdp, edgePoint } = await startFixedBorderDrag(
      page,
      mode,
    )
    const initialCoords = await page.evaluate(
      (id) =>
        window.__TEST__?.listPieces().find((piece) => piece.uid === id)
          ?.pieceCoords,
      uid,
    )
    await touch('touchMove', edgePoint)
    await expect.poll(async () => (await drag())?.targetHex).not.toBeNull()
    // the pan has to reach the border and stop before the target is final
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (
              window as Window & {
                __vibrationCalls?: (number | number[])[]
              }
            ).__vibrationCalls?.filter((call) => call === 12).length ?? 0,
        ),
      )
      .toBe(1)
    await waitForStillCamera(page)
    const heldAtBorder = await drag()
    expect(heldAtBorder?.state).toBe('dragging')
    if (!heldAtBorder || !initialCoords) {
      throw new Error('The border target is missing')
    }
    const borderCoords = getDropCoords(initialCoords, heldAtBorder)
    const vibrationCalls = () =>
      page.evaluate(
        () =>
          (
            window as Window & {
              __vibrationCalls?: (number | number[])[]
            }
          ).__vibrationCalls ?? [],
      )
    await touch('touchEnd')
    await expect.poll(drag).toBeNull()
    await expect
      .poll(() =>
        page.evaluate(
          (id) =>
            window.__TEST__?.listPieces().find((piece) => piece.uid === id)
              ?.pieceCoords,
          uid,
        ),
      )
      .toEqual(borderCoords)
    expect((await vibrationCalls()).filter((call) => call === 12)).toHaveLength(
      1,
    )
    await page.getByRole('button', { name: /^Undo \(/ }).click()
    await expect
      .poll(() =>
        page.evaluate(
          (id) =>
            window.__TEST__?.listPieces().find((piece) => piece.uid === id)
              ?.pieceCoords,
          uid,
        ),
      )
      .toEqual(initialCoords)
    await cdp.detach()
  })
}
