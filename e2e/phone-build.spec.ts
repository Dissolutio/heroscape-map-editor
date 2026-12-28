import { buildDock, pickPieceByName } from './build-tools'
import {
  clickHex,
  expect,
  FIXTURE_URL,
  test,
  waitForAppReady,
  waitForStillMap,
} from './fixtures'

test('mobile places, adjusts, deletes, and finishes', {
  tag: '@smoke',
}, async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const dock = buildDock(page)
  const actions = page.getByRole('toolbar', { name: 'Mobile build actions' })
  await pickPieceByName(page, 'Sand')
  await expect(
    dock.getByRole('button', { name: /^Active Piece / }),
  ).toBeVisible()
  const beforePieces = await page.evaluate(() => window.__TEST__?.listPieces())
  await waitForStillMap(page)
  await clickHex(page, { q: 3, r: 2, altitude: 0 })
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
    .toBe((beforePieces?.length ?? 0) + 1)
  const afterPieces = await page.evaluate(() => window.__TEST__?.listPieces())
  const placed = afterPieces?.find(
    (piece) =>
      !beforePieces?.some((beforePiece) => beforePiece.uid === piece.uid),
  )
  if (!placed) throw new Error('First piece was not placed')
  expect(placed.rotation).toBe(0)
  const toolbox = page.getByTestId('selected-piece-toolbox')
  // A placed piece is not selected, so the next tap can place another.
  await expect(toolbox).toHaveCount(0)
  const dockBefore = await dock.boundingBox()
  await dock.getByRole('button', { name: 'Paint', exact: true }).click()
  await clickHex(page, { q: 3, r: 2, altitude: placed.altitude + 1 })
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toEqual([placed.uid])
  await expect(toolbox).toBeVisible()
  // The toolbox takes the dock's place, so the map keeps its size.
  expect(await dock.boundingBox()).toEqual(dockBefore)
  await expect(
    actions.getByRole('button', { name: 'Rotate Piece' }),
  ).toHaveCount(0)

  const initialAltitude = placed?.altitude ?? 0
  await toolbox.getByRole('button', { name: 'Level Up' }).click()
  await expect
    .poll(() =>
      page.evaluate(
        (uid) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === uid)
            ?.altitude,
        placed.uid,
      ),
    )
    .toBe(initialAltitude + 1)
  await toolbox.getByRole('button', { name: 'Level Down' }).click()
  await expect
    .poll(() =>
      page.evaluate(
        (uid) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === uid)
            ?.altitude,
        placed.uid,
      ),
    )
    .toBe(initialAltitude)
  await toolbox.getByRole('button', { name: 'Rotate piece' }).click()
  await expect
    .poll(() =>
      page.evaluate(
        (uid) =>
          window.__TEST__?.listPieces().find((piece) => piece.uid === uid)
            ?.rotation,
        placed.uid,
      ),
    )
    .toBe(1)

  await expect(
    toolbox.getByRole('button', { name: 'Place another' }),
  ).toHaveCount(0)
  await expect(toolbox.getByRole('button', { name: 'Move' })).toBeVisible()
  await expect(
    page.getByTestId('selected-piece-toolbox').getByRole('button', {
      name: 'Delete',
    }),
  ).toBeVisible()
  await page
    .getByTestId('selected-piece-toolbox')
    .getByRole('button', {
      name: 'Delete',
    })
    .click()
  await actions.getByRole('button', { name: /^Undo/ }).click()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
    .toBe((beforePieces?.length ?? 0) + 1)
  await actions.getByRole('button', { name: /^Redo/ }).click()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
    .toBe(beforePieces?.length ?? 0)

  await actions.getByRole('button', { name: /^Undo/ }).click()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
    .toBe((beforePieces?.length ?? 0) + 1)
  const doneToolbox = page.getByTestId('selected-piece-toolbox')
  await expect(doneToolbox).toBeVisible()
  await doneToolbox.getByRole('button', { name: 'Done' }).click()
  await expect(page.getByTestId('selected-piece-toolbox')).toHaveCount(0)
  await expect(
    dock.getByRole('button', { name: /^Active Piece / }),
  ).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toEqual([])
})
