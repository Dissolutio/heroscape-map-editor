import { openSettingsTab } from './settings'
import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import {
  getObjectiveMarkerFootprint,
  type ObjectiveMarker,
} from '../src/data/objectiveMarkers'
import {
  clickPiece,
  expect,
  findPieceUid,
  mapUrl,
  OBJECTIVE_MARKERS_FIXTURE_HEX_MAP,
  OBJECTIVE_MARKERS_FIXTURE_PIECE_IDS,
  pickFromMenu,
  saveEvidence,
  test,
  waitForAppReady,
  viewFromAbove,
} from './fixtures'

// Settings stays open beside the map while these tests sample the canvas.
// At 1280 px the dock and Settings leave the canvas about 645 px wide; 1600 px
// gives it roughly the width it had before the redesign.
test.use({ viewport: { width: 1600, height: 720 } })

const MIXED_LIGHTING_MAP_URL = mapUrl(OBJECTIVE_MARKERS_FIXTURE_HEX_MAP, [
  ...OBJECTIVE_MARKERS_FIXTURE_PIECE_IDS,
  '0~0~0~0~tr10',
  '0~2~4~0~rw',
  '0~3~0~0~rs2',
  '0~0~4~0~og1',
  '0~5~0~0~tp14',
  '0~4~1~0~w1',
  '0~0~5~0~cws',
  '0~4~3~0~y1',
  '0~3~3~0~y1',
  '1~3~3~0~y0',
  '0~3~4~0~z1',
])

const MODELS = [
  { inventoryID: 'tr10', q: 0, r: 0, label: 'tree' },
  { inventoryID: 'rw', q: 2, r: 4, label: 'road wall' },
  { inventoryID: 'rs2', q: 3, r: 0, label: 'ruin' },
  { inventoryID: 'og1', q: 0, r: 4, label: 'glacier' },
  { inventoryID: 'tp14', q: 5, r: 0, label: 'Superfrog jungle palm' },
  { inventoryID: 'cws', q: 0, r: 5, label: 'castle wall' },
] as const
const UNLIT_OVERLAYS = [
  { inventoryID: 'y0', q: 3, r: 3, label: 'glyph' },
  { inventoryID: 'z1', q: 3, r: 4, label: 'start zone' },
] as const

const CONFIGURATIONS = [
  { tier: 'low', tierLabel: 'Low (classic look)', textures: false },
  { tier: 'medium', tierLabel: 'Medium (diffuse textures)', textures: true },
  { tier: 'high', tierLabel: 'High (PBR textures)', textures: true },
] as const

function sampleLightness(image: PNG, x: number, y: number) {
  const values: number[] = []
  for (let dy = -2; dy <= 2; dy += 1) {
    for (let dx = -2; dx <= 2; dx += 1) {
      const offset = (Math.round(y + dy) * image.width + Math.round(x + dx)) * 4
      values.push(
        image.data[offset] * 0.2126 +
          image.data[offset + 1] * 0.7152 +
          image.data[offset + 2] * 0.0722,
      )
    }
  }
  values.sort((left, right) => left - right)
  return values[Math.floor(values.length / 2)]
}

function sampleColor(
  image: PNG,
  x: number,
  y: number,
  radius = 2,
): [number, number, number] {
  const channels: [number[], number[], number[]] = [[], [], []]
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      const offset = (Math.round(y + dy) * image.width + Math.round(x + dx)) * 4
      channels[0].push(image.data[offset])
      channels[1].push(image.data[offset + 1])
      channels[2].push(image.data[offset + 2])
    }
  }
  return channels.map((channel) => {
    channel.sort((left, right) => left - right)
    return channel[Math.floor(channel.length / 2)]
  }) as [number, number, number]
}

async function movePointerOffCanvas(
  page: Page,
  bounds: { x: number; y: number },
) {
  await page.mouse.move(Math.max(0, bounds.x - 1), Math.max(0, bounds.y - 1))
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().hoveredHex))
    .toBeNull()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().hoveredPieceID))
    .toBe('')
}

async function dismissMapFitNotice(page: Page) {
  const dismiss = page.getByRole('alert').getByRole('button', {
    name: 'Dismiss',
  })
  if (!(await dismiss.isVisible())) return
  await dismiss.click()
  await expect(page.getByRole('alert')).toHaveCount(0)
}

function findOutlinePixels(
  image: PNG,
  canvas: { x: number; y: number },
  point: { x: number; y: number },
) {
  const radius = 60
  const pixels: Array<{
    x: number
    y: number
    color: [number, number, number]
  }> = []
  const outlineColors: [number, number, number][] = [
    [0, 110, 214],
    [40, 169, 255],
  ]
  for (
    let y = Math.max(0, Math.round(canvas.y + point.y - radius));
    y < Math.min(image.height, Math.round(canvas.y + point.y + radius));
    y += 1
  ) {
    for (
      let x = Math.max(0, Math.round(canvas.x + point.x - radius));
      x < Math.min(image.width, Math.round(canvas.x + point.x + radius));
      x += 1
    ) {
      const offset = (y * image.width + x) * 4
      const color: [number, number, number] = [
        image.data[offset],
        image.data[offset + 1],
        image.data[offset + 2],
      ]
      const isBlueOutline = outlineColors.some(
        ([red, green, blue]) =>
          Math.max(
            Math.abs(color[0] - red),
            Math.abs(color[1] - green),
            Math.abs(color[2] - blue),
          ) < 4,
      )
      if (isBlueOutline) {
        pixels.push({ x, y, color })
      }
    }
  }
  return pixels
}

async function sampleHex(
  page: Page,
  image: PNG,
  canvas: { x: number; y: number },
  hex: { q: number; r: number; altitude: number },
) {
  const point = await page.evaluate(
    (target: typeof hex) => window.__TEST__?.screenPosOfHex(target) ?? null,
    hex,
  )
  if (!point) throw new Error(`Hex ${JSON.stringify(hex)} is not on screen`)
  return sampleLightness(image, canvas.x + point.x, canvas.y + point.y)
}

async function sampleMarker(
  page: Page,
  image: PNG,
  canvas: { x: number; y: number },
  uid: string,
  sampleHexes?: { q: number; r: number; altitude: number }[],
) {
  if (sampleHexes) {
    const values = await Promise.all(
      sampleHexes.map(async (hex) => {
        const point = await page.evaluate(
          (target) => window.__TEST__?.screenPosOfHex(target) ?? null,
          hex,
        )
        if (!point)
          throw new Error(`Hex ${JSON.stringify(hex)} is not on screen`)
        return sampleLightness(image, canvas.x + point.x, canvas.y + point.y)
      }),
    )
    values.sort((left, right) => left - right)
    return values[Math.floor(values.length / 2)]
  }

  const point = await page.evaluate(
    (id: string) => window.__TEST__?.screenPosOfObjectiveMarker(id) ?? null,
    uid,
  )
  if (!point) throw new Error(`Objective marker ${uid} is not on screen`)
  const offsets = [
    [22, 12],
    [-22, 12],
    [22, -12],
    [-22, -12],
  ] as const
  const values = offsets.map(([x, y]) =>
    sampleLightness(image, canvas.x + point.x + x, canvas.y + point.y + y),
  )
  values.sort((left, right) => left - right)
  return values[Math.floor(values.length / 2)]
}

test('lit and unlit tiers preserve readable surfaces, shadows, and overlays', async ({
  page,
}) => {
  test.setTimeout(300_000)
  await page.goto(MIXED_LIGHTING_MAP_URL)
  await waitForAppReady(page)
  await dismissMapFitNotice(page)
  await viewFromAbove(page)
  await openSettingsTab(page, '3D View')

  const graphics = page.getByTestId('graphics-tier-select')
  const lights = page.getByRole('checkbox', {
    name: 'Render Lights and Shadows',
  })
  const modelUIDs = await Promise.all(
    MODELS.map((piece) => findPieceUid(page, piece)),
  )
  const landUID = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 2,
    r: 2,
  })
  const unlitOverlayUIDs = await Promise.all(
    UNLIT_OVERLAYS.map((piece) => findPieceUid(page, piece)),
  )
  await clickPiece(page, modelUIDs[2])
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs ?? []),
    )
    .toEqual([modelUIDs[2]])
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.listRenderedObjectiveMarkerUIDs()),
    )
    .toEqual(['objective-ground', 'objective-stacked'])

  for (const { tier, tierLabel, textures } of CONFIGURATIONS) {
    await graphics.click()
    await pickFromMenu(page, tierLabel)
    if (textures) {
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }

    for (const preset of ['Midday', 'Evening (west)'] as const) {
      if (tier === 'low') {
        await graphics.click()
        await pickFromMenu(page, 'Medium (diffuse textures)')
        await expect(page.getByTestId('graphics-texture-status')).toHaveText(
          'Textures ready',
        )
      }

      await page.getByRole('button', { name: '3D look...' }).click()
      const dialog = page.getByRole('dialog', { name: '3D look settings' })
      const presetPicker = dialog.getByRole('combobox', {
        name: 'Lighting preset',
      })
      await presetPicker.click()
      await page.getByRole('option', { name: preset }).click()
      await page.getByRole('button', { name: 'Close 3D look settings' }).click()

      if (tier === 'low') {
        await graphics.click()
        await pickFromMenu(page, tierLabel)
      }

      const landColorsBeforeSelection = new Map<
        boolean,
        { color: [number, number, number]; point: { x: number; y: number } }
      >()
      for (const lightsOn of [true, false]) {
        if ((await lights.isChecked()) !== lightsOn) {
          if (lightsOn) await lights.check()
          else await lights.uncheck()
        }
        await waitForAppReady(page)
        await dismissMapFitNotice(page)
        const landPoint = await page.evaluate(
          (uid: string) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
          landUID,
        )
        if (!landPoint) throw new Error('Land piece is not on screen')
        const landSamplePoint = {
          x: landPoint.x + 12,
          y: landPoint.y - 8,
        }
        const bounds = await page.locator('canvas').first().boundingBox()
        if (!bounds) throw new Error('The WebGL canvas is not visible')
        await movePointerOffCanvas(page, bounds)
        const image = PNG.sync.read(await page.screenshot())
        landColorsBeforeSelection.set(lightsOn, {
          color: sampleColor(
            image,
            bounds.x + landSamplePoint.x,
            bounds.y + landSamplePoint.y,
            3,
          ),
          point: landSamplePoint,
        })
      }
      const landPoint = landColorsBeforeSelection.get(false)?.point
      if (!landPoint) throw new Error('Missing land selection point')
      await page
        .locator('canvas')
        .first()
        .click({
          position: landPoint,
          modifiers: ['Shift'],
        })
      await expect
        .poll(() =>
          page.evaluate(
            () => window.__TEST__?.snapshot().selectedPieceIDs ?? [],
          ),
        )
        .toContain(landUID)
      await expect
        .poll(() =>
          page.evaluate(() => window.__TEST__?.snapshot().pieceOutlineUIDs),
        )
        .toContain(landUID)
      await expect
        .poll(() =>
          page.evaluate(() =>
            window.__TEST__?.listRenderedObjectiveMarkerUIDs(),
          ),
        )
        .toEqual(['objective-ground', 'objective-stacked'])
      await dismissMapFitNotice(page)

      const overlayColorsWithLights = new Map<
        string,
        [number, number, number]
      >()
      let modelOutlinePixelsWithLights: ReturnType<
        typeof findOutlinePixels
      > | null = null
      let landOutlinePixelsWithLights: ReturnType<
        typeof findOutlinePixels
      > | null = null
      for (const lightsOn of [true, false]) {
        if ((await lights.isChecked()) !== lightsOn) {
          if (lightsOn) await lights.check()
          else await lights.uncheck()
        }
        await waitForAppReady(page)
        await dismissMapFitNotice(page)

        const canvas = page.locator('canvas').first()
        const bounds = await canvas.boundingBox()
        if (!bounds) throw new Error('The WebGL canvas is not visible')
        await expect
          .poll(
            async () =>
              (await canvas.getAttribute('data-shadow-camera-bounds')) !== null,
          )
          .toBe(lightsOn)

        const selectedLandPoint = await page.evaluate(
          (uid: string) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
          landUID,
        )
        if (!selectedLandPoint) {
          throw new Error('Selected land piece is not on screen')
        }
        await page.mouse.move(
          bounds.x + selectedLandPoint.x,
          bounds.y + selectedLandPoint.y,
        )
        await expect
          .poll(() =>
            page.evaluate(() => window.__TEST__?.snapshot().hoveredPieceID),
          )
          .toBe(landUID)
        await movePointerOffCanvas(page, bounds)
        await waitForAppReady(page)

        const image = PNG.sync.read(await page.screenshot())
        if (lightsOn && process.env.E2E_EVIDENCE === '1') {
          await saveEvidence(
            page,
            `lighting-materials-${tier}-${preset === 'Midday' ? 'midday' : 'evening'}`,
          )
        }
        const capLightness = await sampleHex(page, image, bounds, {
          q: 4,
          r: 3,
          altitude: 1,
        })
        expect(
          capLightness,
          `legacy/per-hex land cap should not be black at ${tier}, ${preset}, lights ${lightsOn ? 'on' : 'off'}`,
        ).toBeGreaterThan(20)
        const waterLightness = await sampleHex(page, image, bounds, {
          q: 4,
          r: 1,
          altitude: 1,
        })
        expect(
          waterLightness,
          `water cap should remain visible at ${tier}, ${preset}, lights ${lightsOn ? 'on' : 'off'}`,
        ).toBeGreaterThan(12)

        for (const [index, piece] of MODELS.entries()) {
          const point = await page.evaluate(
            (uid: string) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
            modelUIDs[index],
          )
          if (!point) throw new Error(`${piece.label} is not on screen`)
          expect(
            sampleLightness(image, bounds.x + point.x, bounds.y + point.y),
            `${piece.label} should not be black at ${tier}, ${preset}, lights ${lightsOn ? 'on' : 'off'}`,
          ).toBeGreaterThan(12)
          if (piece.label === 'ruin') {
            const outlinePoint = await page.evaluate(
              (target: { q: number; r: number }) =>
                window.__TEST__?.screenPosOfHex({
                  ...target,
                  altitude: 0,
                }) ?? null,
              piece,
            )
            if (!outlinePoint) {
              throw new Error('Selected model outline is not on screen')
            }
            const outlinePixels = findOutlinePixels(image, bounds, outlinePoint)
            expect(
              outlinePixels.length,
              'selected model outline remains visible',
            ).toBeGreaterThan(0)
            if (lightsOn) {
              modelOutlinePixelsWithLights = outlinePixels
            } else {
              if (!modelOutlinePixelsWithLights) {
                throw new Error('Missing lit selected-model outline pixels')
              }
              const unlitOutlineColors = new Map(
                outlinePixels.map(({ x, y, color }) => [`${x},${y}`, color]),
              )
              const sharedOutlinePixels = modelOutlinePixelsWithLights.flatMap(
                (pixel) => {
                  const unlitColor = unlitOutlineColors.get(
                    `${pixel.x},${pixel.y}`,
                  )
                  return unlitColor ? [{ ...pixel, unlitColor }] : []
                },
              )
              expect(
                sharedOutlinePixels.length,
                'selected model outline remains at shared pixels',
              ).toBeGreaterThan(0)
              for (const { color, unlitColor } of sharedOutlinePixels) {
                expect(
                  Math.max(
                    ...color.map((channel, channelIndex) =>
                      Math.abs(channel - unlitColor[channelIndex]),
                    ),
                  ),
                  'selected model outline stays unlit when scene lights toggle',
                ).toBeLessThan(8)
              }
            }
          }
        }

        const landColorBeforeSelection = landColorsBeforeSelection.get(lightsOn)
        if (!landColorBeforeSelection) {
          throw new Error('Missing unselected land color sample')
        }
        const selectedLandColor = sampleColor(
          image,
          bounds.x + landColorBeforeSelection.point.x,
          bounds.y + landColorBeforeSelection.point.y,
          3,
        )
        expect(
          Math.max(
            ...selectedLandColor.map((channel, channelIndex) =>
              Math.abs(channel - landColorBeforeSelection.color[channelIndex]),
            ),
          ),
          'selected land keeps its terrain color',
        ).toBeLessThan(8)

        const outlinePixels = findOutlinePixels(
          image,
          bounds,
          selectedLandPoint,
        )
        expect(
          outlinePixels.length,
          'selected land outline remains visible',
        ).toBeGreaterThan(10)
        if (lightsOn) {
          landOutlinePixelsWithLights = outlinePixels
        } else {
          if (!landOutlinePixelsWithLights) {
            throw new Error('Missing lit selected-land outline pixels')
          }
          for (const { x, y, color } of landOutlinePixelsWithLights) {
            const offset = (y * image.width + x) * 4
            const unlitColor: [number, number, number] = [
              image.data[offset],
              image.data[offset + 1],
              image.data[offset + 2],
            ]
            expect(
              Math.max(
                ...color.map((channel, channelIndex) =>
                  Math.abs(channel - unlitColor[channelIndex]),
                ),
              ),
              'selected land outline stays unlit when scene lights toggle',
            ).toBeLessThan(8)
          }
        }

        for (const [index, piece] of UNLIT_OVERLAYS.entries()) {
          const point = await page.evaluate(
            (uid: string) => window.__TEST__?.screenPosOfPiece(uid) ?? null,
            unlitOverlayUIDs[index],
          )
          if (!point) throw new Error(`${piece.label} is not on screen`)
          const color = sampleColor(
            image,
            bounds.x + point.x,
            bounds.y + point.y,
          )
          expect(
            sampleLightness(image, bounds.x + point.x, bounds.y + point.y),
            `${piece.label} overlay should remain visible`,
          ).toBeGreaterThan(12)
          if (lightsOn) {
            overlayColorsWithLights.set(piece.label, color)
          } else {
            const litColor = overlayColorsWithLights.get(piece.label)
            if (!litColor) {
              throw new Error(`Missing lit ${piece.label} pixel sample`)
            }
            const largestChannelDelta = Math.max(
              ...color.map((channel, channelIndex) =>
                Math.abs(channel - litColor[channelIndex]),
              ),
            )
            expect(
              largestChannelDelta,
              `${piece.label} remains unlit when the scene lights are toggled`,
            ).toBeLessThan(8)
          }
        }

        const blackMarker = await sampleMarker(
          page,
          image,
          bounds,
          'objective-ground',
          getObjectiveMarkerFootprint(
            OBJECTIVE_MARKERS_FIXTURE_HEX_MAP
              .objectiveMarkers[0] as ObjectiveMarker,
          ),
        )
        const whiteMarker = await sampleMarker(
          page,
          image,
          bounds,
          'objective-stacked',
        )
        expect(
          blackMarker,
          'the Basic-material black marker overlay stays dark',
        ).toBeLessThan(80)
        expect(
          whiteMarker,
          'the Basic-material white marker overlay stays bright',
        ).toBeGreaterThan(150)
        expect(
          whiteMarker - blackMarker,
          'overlay colors remain distinct independently of the light rig',
        ).toBeGreaterThan(100)
      }

      await page
        .locator('canvas')
        .first()
        .click({
          position: landPoint,
          modifiers: ['Shift'],
        })
      await expect
        .poll(() =>
          page.evaluate(
            () => window.__TEST__?.snapshot().selectedPieceIDs ?? [],
          ),
        )
        .toEqual([modelUIDs[2]])
      await page.mouse.move(10, 700)
      await waitForAppReady(page)
    }
  }
})
