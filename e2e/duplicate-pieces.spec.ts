import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import { expect, mapUrl, setPen, test, waitForAppReady } from './fixtures'

test('four clicks beside a ladder leave one ladder', async ({ page }) => {
  await page.goto(mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)
  await setPen(page, 'ld', 0, 5)

  const point = await page.evaluate(
    () => window.__TEST__?.screenPosOfHex({ q: 0, r: 0, altitude: 0 }) ?? null,
  )
  if (!point) throw new Error('The target hex is not on screen')

  for (let click = 0; click < 4; click += 1) {
    await page
      .locator('canvas')
      .first()
      .click({
        position: { x: point.x + 8, y: point.y },
      })
  }

  await expect
    .poll(() =>
      page.evaluate(() => {
        const snapshot = window.__TEST__?.snapshot()
        const ladders = window.__TEST__
          ?.listPieces()
          .filter((piece) => piece.inventoryID === 'ld')
        return {
          pieceCount: snapshot?.pieceCount,
          ladderCount: ladders?.length,
        }
      }),
    )
    .toEqual({ pieceCount: FIXTURE_PIECE_IDS.length + 1, ladderCount: 1 })
})
