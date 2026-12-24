import { Pieces } from '../src/types'
import { getBoardHex3DCoords } from '../src/utils/map-utils'
import { buildDock } from './build-tools'
import {
  FIXTURE_URL,
  expect,
  test,
  waitForAppReady,
  waitForStillMap,
} from './fixtures'
import { openSettingsTab } from './settings'

for (const view of [
  { name: 'Flat tiles', camera: "Bird's eye", look: 'Flat tiles' },
  { name: '3D', camera: 'Free camera' },
]) {
  test.describe(`pick from map on touch (${view.name})`, () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

    test('picks the tapped piece and returns to normal editing', async ({
      page,
    }) => {
      await page.goto(FIXTURE_URL)
      await waitForAppReady(page)

      const settings = await openSettingsTab(page, '3D View')
      await settings.getByRole('combobox', { name: 'Camera mode' }).click()
      await page.getByRole('option', { name: view.camera }).click()
      if (view.look) {
        await settings
          .getByRole('combobox', { name: "Bird's eye look" })
          .click()
        await page.getByRole('option', { name: view.look }).click()
      }
      await settings.getByRole('button', { name: 'Close settings' }).click()

      const dock = buildDock(page)
      if (!view.look) {
        await page.getByRole('button', { name: 'Unlock camera' }).click()
        const { x, z } = getBoardHex3DCoords({
          q: 1,
          r: 2,
          s: -3,
          altitude: 0,
        })
        await page.evaluate(
          ({ x, z }) =>
            window.__TEST__?.setCamera([x + 8, 30, z + 12], [x, 0, z]),
          { x, z },
        )
      }
      await waitForStillMap(page)

      const uid = await page.evaluate(
        (inventoryID) =>
          window.__TEST__
            ?.listPieces()
            .find(
              (piece) =>
                piece.inventoryID === inventoryID &&
                piece.pieceCoords.q === 1 &&
                piece.pieceCoords.r === 2 &&
                piece.altitude === 1,
            )?.uid,
        Pieces.rock1,
      )
      const point = uid
        ? await page.evaluate(
            (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
            uid,
          )
        : null
      if (!point) throw new Error('The target piece is not on screen')

      await dock.getByRole('button', { name: 'Pick from map' }).tap()
      await expect
        .poll(() => page.evaluate(() => window.__TEST__?.snapshot().penMode))
        .toBe('pick')
      await page.locator('canvas[data-engine]').tap({ position: point })

      await expect
        .poll(() =>
          page.evaluate(() => {
            const snapshot = window.__TEST__?.snapshot()
            return [snapshot?.penMode, snapshot?.activePieceID]
          }),
        )
        .toEqual(['select', Pieces.rock1])
    })
  })
}
