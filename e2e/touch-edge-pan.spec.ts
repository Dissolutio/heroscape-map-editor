import { getBoardHex3DCoords } from '../src/utils/map-utils'
import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  clickPiece,
  expect,
  findPieceUid,
  mapUrl,
  test,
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
