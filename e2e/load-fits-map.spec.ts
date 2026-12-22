import { expect, mapUrl, test, waitForAppReady } from './fixtures'
import { cubeToPixel } from '../src/utils/hex-utils'

const hexMap = {
  id: 'overhanging-fixture',
  name: 'Overhanging Fixture',
  author: 'e2e',
  version: 1,
  shape: 'rectangle',
  width: 6,
  length: 6,
}
const pieceIds = ['0~4~2~0~g2']

test('loads, grows, and share-round-trips a map with an overhanging piece', async ({
  page,
}) => {
  await page.goto(mapUrl(hexMap, pieceIds))
  const sizeSummary = page.getByRole('alert').filter({
    hasText: 'Hexoscape has adjusted your map dimensions to fit all pieces',
    has: page.getByRole('button', { name: 'Dismiss', exact: true }),
  })
  await expect(sizeSummary).toContainText(
    'Hexoscape has adjusted your map dimensions to fit all pieces',
  )
  await expect(page.getByRole('alert')).toHaveCount(1)
  await waitForAppReady(page)
  let snapshot = await page.evaluate(() => window.__TEST__?.snapshot())
  expect(snapshot?.mapWidth).toBe(7)
  expect(snapshot?.mapLength).toBe(6)
  expect(snapshot?.pieceCount).toBe(1)
  expect(await page.evaluate(() => window.__TEST__?.listPieces())).toEqual([
    expect.objectContaining({
      inventoryID: 'g2',
      pieceCoords: { q: 4, r: 2, s: -6 },
    }),
  ])

  await sizeSummary
    .getByRole('button', { name: 'Dismiss', exact: true })
    .click()
  await expect(page.getByRole('alert')).toHaveCount(0)

  await page.goto(mapUrl({ ...hexMap, width: 7 }, pieceIds))
  await waitForAppReady(page)
  snapshot = await page.evaluate(() => window.__TEST__?.snapshot())
  expect(snapshot?.mapWidth).toBe(7)
  expect(snapshot?.mapLength).toBe(6)
  expect(snapshot?.pieceCount).toBe(1)
})

test('frames distant content on load and on Zoom to map', async ({ page }) => {
  const q = 20
  const content = cubeToPixel({ q, r: 0, s: -q })
  await page.goto(
    mapUrl(
      {
        id: 'distant-content',
        name: 'Distant Content',
        author: 'e2e',
        shape: 'rectangle',
        width: 6,
        length: 6,
      },
      ['0~20~0~0~g1'],
    ),
  )
  await waitForAppReady(page)

  const isTargetAtContent = async () => {
    const target = await page.evaluate(
      () => window.__TEST__?.cameraPose()?.target ?? null,
    )
    return (
      !!target &&
      Math.abs(target[0] - content.x) < 0.001 &&
      Math.abs(target[2] - content.y) < 0.001
    )
  }
  await expect.poll(isTargetAtContent).toBe(true)

  await page.evaluate(() =>
    window.__TEST__?.setCamera([100, 50, 100], [90, 0, 90]),
  )
  await page.getByRole('button', { name: 'Zoom to map' }).click()
  await expect.poll(isTargetAtContent).toBe(true)
})
