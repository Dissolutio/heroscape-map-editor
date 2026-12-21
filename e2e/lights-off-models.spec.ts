import { openSettingsTab } from './settings'
import { PNG } from 'pngjs'
import {
  expect,
  findPieceUid,
  mapUrl,
  pickFromMenu,
  saveEvidence,
  test,
  waitForAppReady,
} from './fixtures'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'

// Settings stays open beside the map while these tests sample the canvas.
// At 1280 px the dock and Settings leave the canvas about 645 px wide; 1600 px
// gives it roughly the width it had before the redesign.
test.use({ viewport: { width: 1600, height: 720 } })

const MODEL_FIXTURE_URL = mapUrl(FIXTURE_HEX_MAP, [
  ...FIXTURE_PIECE_IDS,
  '0~0~0~0~tr10',
  '0~2~4~0~rw',
  '0~3~0~0~rs2',
  '0~0~4~0~og1',
])

const MODELS = [
  { inventoryID: 'tr10', q: 0, r: 0, name: 'forest tree' },
  { inventoryID: 'rw', q: 2, r: 4, name: 'road wall' },
  { inventoryID: 'rs2', q: 3, r: 0, name: 'ruin' },
  { inventoryID: 'og1', q: 0, r: 4, name: 'glacier' },
] as const

function sampleLightness(image: PNG, x: number, y: number) {
  const lightnessValues: number[] = []
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const offset = (Math.round(y + dy) * image.width + Math.round(x + dx)) * 4
      const red = image.data[offset]
      const green = image.data[offset + 1]
      const blue = image.data[offset + 2]
      lightnessValues.push(red * 0.2126 + green * 0.7152 + blue * 0.0722)
    }
  }
  lightnessValues.sort((left, right) => left - right)
  return lightnessValues[Math.floor(lightnessValues.length / 2)]
}

test('textured models stay visible with lights off at Low and High', async ({
  page,
}) => {
  test.setTimeout(180_000)
  await page.goto(MODEL_FIXTURE_URL)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')

  const graphics = page.getByTestId('graphics-tier-select')
  const lights = page.getByRole('checkbox', {
    name: 'Render Lights and Shadows',
  })
  const uids = await Promise.all(
    MODELS.map((piece) => findPieceUid(page, piece)),
  )

  for (const [tier, label] of [
    ['low', 'Low (classic look)'],
    ['high', 'High (PBR textures)'],
  ] as const) {
    await graphics.click()
    await pickFromMenu(page, label)
    if (tier === 'high') {
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }
    await lights.uncheck()
    await waitForAppReady(page)

    const canvas = await page.locator('canvas').first().boundingBox()
    if (!canvas) throw new Error('The WebGL canvas is not visible')
    const positions = await Promise.all(
      uids.map(async (uid) => ({
        uid,
        point: await page.evaluate(
          (id) => window.__TEST__?.screenPosOfPiece(id) ?? null,
          uid,
        ),
      })),
    )
    const image = PNG.sync.read(await page.screenshot())
    await saveEvidence(page, `lights-off-models-${tier}-off`)
    for (const [index, { point }] of positions.entries()) {
      if (!point) throw new Error(`${MODELS[index].name} is not on screen`)
      expect(
        sampleLightness(image, canvas.x + point.x, canvas.y + point.y),
        `${MODELS[index].name} should not be near-black with lights off at ${tier}`,
      ).toBeGreaterThan(24)
    }

    await lights.check()
    await waitForAppReady(page)
    const litImage = PNG.sync.read(await page.screenshot())
    for (const [index, { point }] of positions.entries()) {
      if (!point) throw new Error(`${MODELS[index].name} is not on screen`)
      expect(
        sampleLightness(litImage, canvas.x + point.x, canvas.y + point.y),
        `${MODELS[index].name} should render with lights on at ${tier}`,
      ).toBeGreaterThan(5)
    }
  }
})
