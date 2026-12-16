import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import {
  clickHex,
  expect,
  mapUrl,
  setPen,
  test,
  waitForAppReady,
} from './fixtures'

test('a glyph follows land placement and undo restores both pieces', async ({
  page,
}) => {
  const glyphAtOrigin = () =>
    page.evaluate(
      () =>
        window.__TEST__
          ?.snapshot()
          .glyphs.find(
            (glyph) =>
              glyph.pieceCoords.q === 0 &&
              glyph.pieceCoords.r === 0 &&
              glyph.pieceCoords.s === 0,
          )?.altitude ?? null,
    )

  await page.goto(mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)

  await setPen(page, 'y0', 1)
  await clickHex(page, { q: 0, r: 0, altitude: 0 })
  await expect.poll(glyphAtOrigin).toBe(0)

  const painted = await page.evaluate(() =>
    window.__TEST__?.paintPiece('g1', { q: 0, r: 0, s: 0 }, 0, 0),
  )
  expect(painted).toBe(true)
  await waitForAppReady(page)
  await expect.poll(glyphAtOrigin).toBe(1)

  await page.keyboard.press('Control+z')
  await waitForAppReady(page)

  await expect.poll(glyphAtOrigin).toBe(0)
  expect(
    await page.evaluate(() =>
      window.__TEST__
        ?.listPieces()
        .some(
          (piece) =>
            piece.inventoryID === 'g1' &&
            piece.pieceCoords.q === 0 &&
            piece.pieceCoords.r === 0 &&
            piece.pieceCoords.s === 0,
        ),
    ),
  ).toBe(false)
})
