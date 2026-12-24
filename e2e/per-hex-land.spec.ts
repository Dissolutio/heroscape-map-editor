import { openSettingsTab } from './settings'
import type { Page } from '@playwright/test'
import {
  clickPiece,
  pickFromMenu,
  expect,
  findPieceUid,
  FIXTURE_URL,
  mapUrl,
  test,
  waitForAppReady,
  viewFromAbove,
} from './fixtures'
import { PNG } from 'pngjs'
import {
  FIXTURE_HEX_MAP,
  FIXTURE_PIECE_COUNT,
  FIXTURE_PIECE_IDS,
} from './fixture-map'

// Settings stays open beside the map while these tests sample the canvas.
// At 1280 px the dock and Settings leave the canvas about 645 px wide; 1600 px
// gives it roughly the width it had before the redesign.
test.use({ viewport: { width: 1600, height: 720 } })

type ScreenPoint = { x: number; y: number }
type RGB = [number, number, number]

const TEXTURED_FLUID_PIECE_IDS = [
  ...FIXTURE_PIECE_IDS,
  '0~2~3~0~w1',
  '0~-2~4~0~ws1',
  '0~-1~4~0~sh1',
]

function samplePixel(image: PNG, x: number, y: number): RGB {
  const channels: [number[], number[], number[]] = [[], [], []]
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const offset = (Math.round(y + dy) * image.width + Math.round(x + dx)) * 4
      channels[0].push(image.data[offset])
      channels[1].push(image.data[offset + 1])
      channels[2].push(image.data[offset + 2])
    }
  }
  return channels.map((channel) => {
    channel.sort((a, b) => a - b)
    return channel[4]
  }) as RGB
}

function samplePixelMaxChannelRange(
  image: PNG,
  x: number,
  y: number,
  radius: number,
) {
  const minimum = [255, 255, 255]
  const maximum = [0, 0, 0]
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const offset = (Math.round(y + dy) * image.width + Math.round(x + dx)) * 4
      for (let channel = 0; channel < 3; channel += 1) {
        const value = image.data[offset + channel]
        minimum[channel] = Math.min(minimum[channel], value)
        maximum[channel] = Math.max(maximum[channel], value)
      }
    }
  }
  return Math.max(...maximum.map((value, channel) => value - minimum[channel]))
}

function maxChannelDelta(left: RGB, right: RGB) {
  return Math.max(
    Math.abs(left[0] - right[0]),
    Math.abs(left[1] - right[1]),
    Math.abs(left[2] - right[2]),
  )
}

function lightness([red, green, blue]: RGB) {
  return red * 0.2126 + green * 0.7152 + blue * 0.0722
}

async function sampleCanvasPoints(
  page: Page,
  points: Record<string, ScreenPoint>,
) {
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('The WebGL canvas is not visible')
  const image = PNG.sync.read(await page.screenshot())
  return Object.fromEntries(
    Object.entries(points).map(([name, point]) => [
      name,
      samplePixel(image, canvas.x + point.x, canvas.y + point.y),
    ]),
  ) as Record<string, RGB>
}

async function sampleCanvasTextureVariation(
  page: Page,
  points: Record<string, ScreenPoint>,
) {
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('The WebGL canvas is not visible')
  const image = PNG.sync.read(await page.screenshot())
  return Object.fromEntries(
    Object.entries(points).map(([name, point]) => [
      name,
      samplePixelMaxChannelRange(
        image,
        canvas.x + point.x,
        canvas.y + point.y,
        4,
      ),
    ]),
  ) as Record<string, number>
}

function countChangedPixels(
  before: PNG,
  after: PNG,
  point: ScreenPoint,
  radius: number,
) {
  let changed = 0
  for (
    let y = Math.max(0, Math.round(point.y - radius));
    y < Math.min(before.height, Math.round(point.y + radius));
    y += 1
  ) {
    for (
      let x = Math.max(0, Math.round(point.x - radius));
      x < Math.min(before.width, Math.round(point.x + radius));
      x += 1
    ) {
      const offset = (y * before.width + x) * 4
      const beforeColor: RGB = [
        before.data[offset],
        before.data[offset + 1],
        before.data[offset + 2],
      ]
      const afterColor: RGB = [
        after.data[offset],
        after.data[offset + 1],
        after.data[offset + 2],
      ]
      if (maxChannelDelta(beforeColor, afterColor) > 24) changed += 1
    }
  }
  return changed
}

test('per-hex land mode loads without console errors and selects a hex', async ({
  page,
}) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))

  await page.goto(`${FIXTURE_URL}&perHexLand=1&graphicsTier=medium`)
  await waitForAppReady(page)

  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, uid)

  await expect(page.getByTestId('app-status')).toContainText('1 selected')
  await page.mouse.move(10, 700)
  await waitForAppReady(page)
  const snapshot = await page.evaluate(() => window.__TEST__?.snapshot())
  expect(snapshot?.selectedPieceIDs).toEqual([uid])
  const cap = await page.evaluate(
    (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
    uid,
  )
  if (!cap) throw new Error('The selected cap is not on screen')
  const selectedCapColor = await sampleCanvasPoints(page, { cap })
  expect(selectedCapColor.cap[0]).toBeGreaterThan(selectedCapColor.cap[2] + 30)
  expect(selectedCapColor.cap[1]).toBeGreaterThan(selectedCapColor.cap[2] + 30)
  expect(selectedCapColor.cap[2]).toBeGreaterThan(5)
  const selectedTextureVariation = await sampleCanvasTextureVariation(page, {
    cap,
  })
  expect(selectedTextureVariation.cap).toBeGreaterThan(3)
  expect(snapshot?.landInstanceCounts).toEqual({
    solid: FIXTURE_PIECE_COUNT,
    fluid: 0,
  })
  expect(errors).toEqual([])
})

test('exposed grass sides remain visible beside water and edge start zones', async ({
  page,
}) => {
  const map = mapUrl(FIXTURE_HEX_MAP, [
    '0~0~0~0~g1',
    '0~1~0~0~w1',
    '0~0~0~0~z7',
  ])

  for (const tier of ['medium', 'high']) {
    await page.goto(`${map}&perHexLand=1&graphicsTier=${tier}`)
    await waitForAppReady(page)
    await viewFromAbove(page)
    await openSettingsTab(page, '3D View')
    await page.mouse.move(10, 700)
    await expect(page.getByTestId('graphics-texture-status')).toHaveText(
      'Textures ready',
    )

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
    await waitForAppReady(page)

    const points = await page.evaluate(() => {
      const bridge = window.__TEST__
      if (!bridge) throw new Error('The e2e map bridge is unavailable')
      const sidePoint = (edge: number) => {
        const bottom = bridge.screenPosOfHexEdge({
          q: 0,
          r: 0,
          altitude: -1,
          edge,
        })
        const top = bridge.screenPosOfHexEdge({
          q: 0,
          r: 0,
          altitude: 0,
          edge,
        })
        if (!bottom || !top) {
          throw new Error('A grass-side sample point is not on screen')
        }
        return {
          x: bottom.x + (top.x - bottom.x) * 0.75,
          y: bottom.y + (top.y - bottom.y) * 0.75,
        }
      }
      const background = bridge.screenPosOfHex({
        q: 4,
        r: 4,
        altitude: 0,
      })
      if (!background) throw new Error('The background sample is not on screen')
      return {
        waterSide: sidePoint(0),
        edgeSide: sidePoint(3),
        background,
      }
    })
    const colors = await sampleCanvasPoints(page, points)
    for (const side of [colors.waterSide, colors.edgeSide]) {
      expect(maxChannelDelta(side, colors.background)).toBeGreaterThan(30)
      expect(side[0]).toBeGreaterThan(side[2] * 1.5)
    }
  }
})

test('per-hex land pixels stay colored across lights and shadows toggles', async ({
  page,
}) => {
  const map = mapUrl(FIXTURE_HEX_MAP, TEXTURED_FLUID_PIECE_IDS)
  await page.goto(`${map}&perHexLand=1`)
  await waitForAppReady(page)
  await openSettingsTab(page, '3D View')

  const solidUID = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  const fluidUID = await findPieceUid(page, {
    inventoryID: 'w1',
    q: 2,
    r: 3,
  })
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
  await waitForAppReady(page)
  const initialSnapshot = await page.evaluate(() => window.__TEST__?.snapshot())
  expect(initialSnapshot?.selectedPieceIDs).toEqual([])

  const points = await page.evaluate(
    ({ solidUID, fluidUID }) => {
      const bridge = window.__TEST__
      if (!bridge) throw new Error('The e2e map bridge is unavailable')
      const sideBottom = bridge.screenPosOfHexEdge({
        q: 0,
        r: 2,
        altitude: -1,
        edge: 1,
      })
      const sideTop = bridge.screenPosOfHexEdge({
        q: 0,
        r: 2,
        altitude: 0,
        edge: 1,
      })
      const solid = bridge.screenPosOfPiece(solidUID)
      const fluid = bridge.screenPosOfPiece(fluidUID)
      const background = bridge.screenPosOfHex({
        q: 3,
        r: 2,
        altitude: 0,
      })
      if (!sideBottom || !sideTop || !solid || !fluid || !background) {
        throw new Error('A per-hex pixel sample point is not on screen')
      }
      return {
        solid,
        fluid,
        background,
        side: {
          x: (sideBottom.x + sideTop.x) / 2,
          y: (sideBottom.y + sideTop.y) / 2,
        },
      }
    },
    { solidUID, fluidUID },
  )
  const lights = page.getByRole('checkbox', {
    name: 'Render Lights and Shadows',
  })
  await expect(lights).toBeChecked()

  const expectUnlitAppearance = async () => {
    const colors = await sampleCanvasPoints(page, points)
    expect(lightness(colors.solid)).toBeGreaterThan(40)
    expect(maxChannelDelta(colors.solid, [124, 154, 60])).toBeLessThan(85)
    expect(maxChannelDelta(colors.side, [151, 90, 58])).toBeLessThan(100)
    expect(maxChannelDelta(colors.fluid, colors.background)).toBeGreaterThan(40)
  }
  const expectLitAppearance = async () => {
    const colors = await sampleCanvasPoints(page, points)
    expect(lightness(colors.solid)).toBeGreaterThan(60)
    expect(maxChannelDelta(colors.solid, [124, 154, 60])).toBeLessThan(85)
    expect(maxChannelDelta(colors.side, [151, 90, 58])).toBeLessThan(100)
    expect(maxChannelDelta(colors.fluid, colors.background)).toBeGreaterThan(40)
  }

  await expectLitAppearance()
  await lights.uncheck()
  await waitForAppReady(page)
  await expectUnlitAppearance()
  await lights.check()
  await waitForAppReady(page)
  await expectLitAppearance()

  await clickPiece(page, solidUID)
  await page.mouse.move(10, 700)
  await waitForAppReady(page)
  const selected = await page.evaluate(() => window.__TEST__?.snapshot())
  expect(selected?.selectedPieceIDs).toEqual([solidUID])

  for (const enabled of [false, true]) {
    if (enabled) {
      await lights.check()
    } else {
      await lights.uncheck()
    }
    await waitForAppReady(page)
    const colors = await sampleCanvasPoints(page, points)
    expect(lightness(colors.solid)).toBeGreaterThan(40)
    expect(colors.side[0]).toBeGreaterThan(colors.side[2] * 2)
    expect(colors.side[0]).toBeGreaterThan(colors.side[1])
    expect(colors.side[1]).toBeGreaterThan(colors.side[2])
    expect(maxChannelDelta(colors.side, [151, 90, 58])).toBeLessThan(100)
    const snapshot = await page.evaluate(() => window.__TEST__?.snapshot())
    expect(snapshot?.selectedPieceIDs).toEqual([solidUID])
  }
})

test('diffuse textures survive tier and lighting changes', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))

  const map = mapUrl(FIXTURE_HEX_MAP, TEXTURED_FLUID_PIECE_IDS)
  await page.goto(map)
  await waitForAppReady(page)
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().landRenderer),
    )
    .toBe('legacy')
  await openSettingsTab(page, '3D View')
  const graphics = page.getByTestId('graphics-tier-select')
  await graphics.click()
  await pickFromMenu(page, 'Medium (diffuse textures)')
  await expect(page.getByTestId('graphics-texture-status')).toHaveText(
    'Textures ready',
  )
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().landRenderer),
    )
    .toBe('per-hex')

  const lights = page.getByRole('checkbox', {
    name: 'Render Lights and Shadows',
  })
  const grassUID = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  const waterUID = await findPieceUid(page, {
    inventoryID: 'w1',
    q: 2,
    r: 3,
  })
  const swampWaterUID = await findPieceUid(page, {
    inventoryID: 'ws1',
    q: -2,
    r: 4,
  })
  const shadowUID = await findPieceUid(page, {
    inventoryID: 'sh1',
    q: -1,
    r: 4,
  })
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
  await waitForAppReady(page)

  const points = await page.evaluate(
    ({ grassUID, waterUID, swampWaterUID, shadowUID }) => {
      const bridge = window.__TEST__
      if (!bridge) throw new Error('The e2e map bridge is unavailable')
      const grass = bridge.screenPosOfPiece(grassUID)
      const water = bridge.screenPosOfPiece(waterUID)
      const swampWater = bridge.screenPosOfPiece(swampWaterUID)
      const shadow = bridge.screenPosOfPiece(shadowUID)
      const background = bridge.screenPosOfHex({
        q: 3,
        r: 2,
        altitude: 0,
      })
      if (!grass || !water || !swampWater || !shadow || !background) {
        throw new Error('A diffuse-texture sample point is not on screen')
      }
      return { grass, water, swampWater, shadow, background }
    },
    { grassUID, waterUID, swampWaterUID, shadowUID },
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (!canvas) throw new Error('The WebGL canvas is not visible')

  const expectTexturedCaps = async () => {
    const textureVariation = await sampleCanvasTextureVariation(page, {
      grass: points.grass,
      water: points.water,
      swampWater: points.swampWater,
      shadow: points.shadow,
    })
    expect(textureVariation.grass).toBeGreaterThan(10)
    expect(textureVariation.water).toBeGreaterThan(10)
    expect(textureVariation.swampWater).toBeGreaterThan(3)
    expect(textureVariation.shadow).toBeGreaterThan(1)
  }
  const expectVisibleTiles = async () => {
    const colors = await sampleCanvasPoints(page, points)
    expect(lightness(colors.grass)).toBeGreaterThan(35)
    expect(maxChannelDelta(colors.grass, colors.background)).toBeGreaterThan(35)
    expect(maxChannelDelta(colors.water, colors.background)).toBeGreaterThan(35)
  }
  const chooseTier = async (label: string) => {
    await graphics.click()
    await pickFromMenu(page, label)
    await waitForAppReady(page)
  }

  await expect(graphics).toContainText('Medium (diffuse textures)')
  await expect(lights).toBeChecked()
  await expectVisibleTiles()
  await expectTexturedCaps()

  await lights.uncheck()
  await waitForAppReady(page)
  await expectVisibleTiles()
  await expectTexturedCaps()
  await page.mouse.move(10, 10)
  await waitForAppReady(page)
  const grassPoint = {
    x: canvas.x + points.grass.x,
    y: canvas.y + points.grass.y,
  }
  const imageBeforeHover = PNG.sync.read(await page.screenshot())
  const grassColorBeforeHover = samplePixel(
    imageBeforeHover,
    grassPoint.x,
    grassPoint.y,
  )
  await page.mouse.move(canvas.x + points.grass.x, canvas.y + points.grass.y)
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().hoveredPieceID))
    .toBe(grassUID)
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().pieceOutlineUIDs),
    )
    .toContain(grassUID)
  const imageWithHover = PNG.sync.read(await page.screenshot())
  expect(
    countChangedPixels(imageBeforeHover, imageWithHover, grassPoint, 50),
  ).toBeGreaterThan(10)
  expect(
    maxChannelDelta(
      samplePixel(imageWithHover, grassPoint.x, grassPoint.y),
      grassColorBeforeHover,
    ),
  ).toBeLessThan(8)

  await lights.check()
  await waitForAppReady(page)
  await expectVisibleTiles()
  await expectTexturedCaps()

  await chooseTier('Low (classic look)')
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().landRenderer),
    )
    .toBe('legacy')
  await expectVisibleTiles()
  await chooseTier('Medium (diffuse textures)')
  await expect(page.getByTestId('graphics-texture-status')).toHaveText(
    'Textures ready',
  )
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().landRenderer),
    )
    .toBe('per-hex')
  await expectTexturedCaps()

  await chooseTier('High (PBR textures)')
  await expect(page.getByTestId('graphics-texture-status')).toHaveText(
    'Textures ready',
  )
  await expect(lights).toBeChecked()
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().landRenderer),
    )
    .toBe('per-hex')
  await expectTexturedCaps()

  await chooseTier('Low (classic look)')
  await expect
    .poll(async () =>
      page.evaluate(() => window.__TEST__?.snapshot().landRenderer),
    )
    .toBe('legacy')
  await expectVisibleTiles()
  await lights.uncheck()
  await waitForAppReady(page)
  await expectVisibleTiles()
  await lights.check()
  await waitForAppReady(page)
  await expectVisibleTiles()
  expect(errors).toEqual([])
})
