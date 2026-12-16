import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  clickHex,
  clickPiece,
  expect,
  hoverHex,
  mapUrl,
  saveEvidence,
  setPen,
  test,
  waitForAppReady,
} from './fixtures'

const ROAD_WALL_MAP = { ...FIXTURE_HEX_MAP, width: 14, length: 8 }
const PIECES = [
  '0~2~4~0~w1',
  '0~3~4~0~w1',
  '0~4~4~0~w1',
  '0~5~4~0~w1',
  '0~2~5~0~w1',
  '0~7~4~0~g1',
  '0~8~4~0~g1',
  '0~9~4~0~g1',
  '0~10~4~0~g1',
  '0~6~5~0~g1',
  '0~7~5~0~g1',
  '0~8~5~0~g1',
  '0~9~5~0~g1',
  '0~10~5~0~g1',
]

test('places a road wall over fluid one level up and selects it', async ({
  page,
}) => {
  await page.goto(mapUrl(ROAD_WALL_MAP, PIECES))
  await waitForAppReady(page)

  await setPen(page, 'rw', 0, 0)
  await hoverHex(page, { q: 2, r: 5, altitude: 1 })
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().placementPreview),
    )
    .toMatchObject({ status: 'ok', altitude: 1 })
  await clickHex(page, { q: 2, r: 5, altitude: 1 })

  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().roadWalls.length),
    )
    .toBe(1)
  const waterWall = await page.evaluate(
    () =>
      window.__TEST__
        ?.snapshot()
        .roadWalls.find(
          ({ pieceCoords }) => pieceCoords.q === 2 && pieceCoords.r === 4,
        ) ?? null,
  )
  if (!waterWall) throw new Error('The fluid-seated road wall was not placed')
  expect(waterWall).toMatchObject({
    inventoryID: 'rw',
    altitude: 1,
    pieceCoords: { q: 2, r: 4 },
  })

  await setPen(page, 'rw', 0, 0)
  await clickHex(page, { q: 7, r: 5, altitude: 1 })
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().roadWalls.length),
    )
    .toBe(2)
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__TEST__
            ?.snapshot()
            .roadWalls.find(
              ({ pieceCoords }) => pieceCoords.q === 7 && pieceCoords.r === 4,
            )?.altitude,
      ),
    )
    .toBe(0)

  await setPen(page, 'select', 1)
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().placementPreview),
    )
    .toBeNull()
  await expect
    .poll(() =>
      page.evaluate(
        () => window.__TEST__?.snapshot().roadWallMaterials.length ?? 0,
      ),
    )
    .toBeGreaterThanOrEqual(4)
  const camera = await page.evaluate(() => window.__TEST__?.cameraPose())
  if (!camera) throw new Error('The e2e camera bridge is unavailable')
  await page.evaluate(
    ({ target }) =>
      window.__TEST__?.setCamera(
        [target[0] + 8, target[1] + 12, target[2] + 8],
        target,
      ),
    camera,
  )
  await page.mouse.move(0, 0)
  await waitForAppReady(page)
  await saveEvidence(page, 'road-wall-on-water-next-to-grass')

  await clickPiece(page, waterWall.uid)
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toContain(waterWall.uid)
})
