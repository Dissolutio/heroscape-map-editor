import type { Page } from '@playwright/test'
import { PNG } from 'pngjs'
import {
  hexUtilsAdd,
  hexUtilsGetNeighborForRotation,
} from '../src/utils/hex-utils'
import { isFluidTerrainHex } from '../src/utils/board-utils'
import {
  expect,
  findPieceUid,
  mapUrl,
  pickFromMenu,
  saveEvidence,
  test,
  waitForAppReady,
} from './fixtures'
import { openSettingsTab } from './settings'

const hexMap = {
  id: 'unsupported-outline',
  name: 'Unsupported Outline',
  author: '',
  version: 1,
  shape: 'rectangle',
  width: 10,
  length: 8,
}

type Point = { x: number; y: number }
type RGB = [number, number, number]
type PieceHex = {
  q: number
  r: number
  altitude: number
  terrain?: string
}

function pixel(image: PNG, point: Point): RGB {
  const x = Math.round(point.x)
  const y = Math.round(point.y)
  const offset = (y * image.width + x) * 4
  return [image.data[offset], image.data[offset + 1], image.data[offset + 2]]
}

function isYellow([red, green, blue]: RGB) {
  return red > 160 && green > 130 && blue < 110
}

function isRed([red, green, blue]: RGB) {
  return red > 125 && green < 110 && blue < 110
}

function isBlue([red, , blue]: RGB) {
  return red < 100 && blue > 120
}

async function getVisibleOutlineEdges(page: Page, uid: string) {
  const hexes = await page.evaluate(
    (pieceUID) => window.__TEST__?.listPieceHexes(pieceUID) ?? [],
    uid,
  )
  const hexSet = new Set(hexes.map(({ q, r }) => `${q},${r}`))
  return hexes.flatMap((hex: PieceHex) =>
    Array.from({ length: 6 }, (_, edge) => {
      const neighbor = hexUtilsAdd(
        { q: hex.q, r: hex.r, s: -hex.q - hex.r },
        hexUtilsGetNeighborForRotation(edge),
      )
      return hexSet.has(`${neighbor.q},${neighbor.r}`) ? null : { ...hex, edge }
    }).filter((item) => item !== null),
  )
}

async function sampleOutlineEdges(
  page: Page,
  edges: Array<PieceHex & { edge: number }>,
): Promise<RGB[][]> {
  const points = await page.evaluate(
    (samples) =>
      samples.map(({ hex, fluid }) => {
        const altitude = hex.altitude + 0.077
        const surface = fluid ? 'fluid' : 'solid'
        const center = window.__TEST__?.screenPosOfHex({
          ...hex,
          altitude,
          surface,
        })
        const edge = window.__TEST__?.screenPosOfHexEdge({
          ...hex,
          altitude,
          edge: hex.edge,
          surface,
        })
        if (!center || !edge) return null
        const boundaryScale = 0.5 / 0.35
        const boundary = {
          x: center.x + (edge.x - center.x) * boundaryScale,
          y: center.y + (edge.y - center.y) * boundaryScale,
        }
        const length = Math.hypot(edge.x - center.x, edge.y - center.y)
        const outward = {
          x: (edge.x - center.x) / length,
          y: (edge.y - center.y) / length,
        }
        return Array.from({ length: 20 }, (_, index) => {
          const distance = index - 5
          return {
            x: boundary.x + outward.x * distance,
            y: boundary.y + outward.y * distance,
          }
        })
      }),
    edges.map((hex) => ({
      hex,
      fluid: isFluidTerrainHex(hex.terrain ?? ''),
    })),
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (points.some((edge) => !edge) || !canvas)
    throw new Error('Outline pixel sample is off screen')
  const image = PNG.sync.read(await page.screenshot())
  return points.map((edge) =>
    edge!.map(({ x, y }) => pixel(image, { x: x + canvas.x, y: y + canvas.y })),
  )
}

async function samplePieceCenters(page: Page, uids: string[]): Promise<RGB[]> {
  const centers = await page.evaluate(
    (pieceUIDs) =>
      pieceUIDs.map(
        (pieceUID) => window.__TEST__?.screenPosOfPiece(pieceUID) ?? null,
      ),
    uids,
  )
  const canvas = await page.locator('canvas').first().boundingBox()
  if (centers.some((center) => !center) || !canvas)
    throw new Error('Piece center is off screen')
  const image = PNG.sync.read(await page.screenshot())
  return centers.map((center) =>
    pixel(image, { x: center!.x + canvas.x, y: center!.y + canvas.y }),
  )
}

async function expectOutlineOnEverySide(
  page: Page,
  uid: string,
  color: (rgb: RGB) => boolean,
) {
  const edges = await getVisibleOutlineEdges(page, uid)
  expect(edges.length).toBeGreaterThan(0)
  await expectOutlineOnEdges(page, edges, color)
}

async function expectOutlineOnEdges(
  page: Page,
  edges: Array<PieceHex & { edge: number }>,
  color: (rgb: RGB) => boolean,
) {
  const samplesPerEdge = await sampleOutlineEdges(page, edges)
  for (const [index, samples] of samplesPerEdge.entries()) {
    const edge = edges[index]
    let longestRun = 0
    let run = 0
    for (const sample of samples) {
      run = color(sample) ? run + 1 : 0
      longestRun = Math.max(longestRun, run)
    }
    expect(
      longestRun,
      `outline width at ${edge.q},${edge.r}, side ${edge.edge}`,
    ).toBeGreaterThanOrEqual(3)
  }
}

async function setBirdsEye(
  page: Page,
  look: 'Models' | 'Flat tiles',
  theme: 'light' | 'dark',
) {
  const general = await openSettingsTab(page, 'General')
  await general.getByRole('combobox', { name: 'Theme' }).click()
  await page
    .getByRole('option', {
      name: theme === 'dark' ? 'Dark' : 'Light',
      exact: true,
    })
    .click()
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: "Bird's eye" }).click()
  await settings.getByRole('combobox', { name: "Bird's eye look" }).click()
  await page.getByRole('option', { name: look }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)
}

for (const viewport of [
  { width: 360, height: 640 },
  { width: 1280, height: 800 },
]) {
  for (const look of ['Models', 'Flat tiles'] as const) {
    for (const theme of ['light', 'dark'] as const) {
      test(`unsupported bands cover every side at ${viewport.width}px (${look}, ${theme})`, async ({
        page,
      }) => {
        await page.setViewportSize(viewport)
        await page.goto(mapUrl(hexMap, ['1~2~2~0~g1', '1~6~2~0~g3']))
        await waitForAppReady(page)
        await setBirdsEye(page, look, theme)

        const oneHex = await findPieceUid(page, {
          inventoryID: 'g1',
          q: 2,
          r: 2,
          altitude: 1,
        })
        const threeHex = await findPieceUid(page, {
          inventoryID: 'g3',
          q: 6,
          r: 2,
          altitude: 1,
        })
        await expectOutlineOnEverySide(page, oneHex, isYellow)
        await expectOutlineOnEverySide(page, threeHex, isYellow)
        const centers = await samplePieceCenters(page, [oneHex, threeHex])
        expect(centers.every((center) => !isYellow(center))).toBe(true)

        await page.evaluate((uid) => {
          window.__TEST__?.setSelectedPieceIDs([uid])
        }, oneHex)
        await waitForAppReady(page)
        const selectedEdge = (await getVisibleOutlineEdges(page, oneHex))[0]
        if (!selectedEdge) throw new Error('Selected piece has no outline')
        const [selectedColors] = await sampleOutlineEdges(page, [selectedEdge])
        const blueIndex = selectedColors.findIndex(isBlue)
        const yellowIndex = selectedColors.findIndex(isYellow)
        expect(blueIndex).toBeGreaterThanOrEqual(0)
        expect(yellowIndex).toBeGreaterThan(blueIndex)
      })
    }
  }
}

for (const theme of ['light', 'dark'] as const) {
  test(`unsupported bands remain distinct across terrain colors (${theme})`, async ({
    page,
  }) => {
    const terrainPieces = [
      { inventoryID: 'g1', q: 1 },
      { inventoryID: 's1', q: 3 },
      { inventoryID: 'r1', q: 5 },
      { inventoryID: 'w1', q: 7 },
      { inventoryID: 'l1', q: 9 },
    ]
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(
      mapUrl(
        { ...hexMap, width: 12 },
        terrainPieces.map(({ inventoryID, q }) => `1~${q}~2~0~${inventoryID}`),
      ),
    )
    await waitForAppReady(page)
    await setBirdsEye(page, 'Flat tiles', theme)

    const uids = await Promise.all(
      terrainPieces.map(({ inventoryID, q }) =>
        findPieceUid(page, { inventoryID, q, r: 2, altitude: 1 }),
      ),
    )
    const edges = (
      await Promise.all(uids.map((uid) => getVisibleOutlineEdges(page, uid)))
    ).flat()
    await expectOutlineOnEdges(page, edges, isYellow)
    const centers = await samplePieceCenters(page, uids)
    expect(centers.every((center) => !isYellow(center))).toBe(true)
    await saveEvidence(page, `unsupported-outline-terrains-${theme}`)
  })
}

test('unsupported bands remain visible in every graphics tier', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto(mapUrl(hexMap, ['1~2~2~0~g1']))
  await waitForAppReady(page)
  await setBirdsEye(page, 'Flat tiles', 'dark')
  const uid = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 2,
    r: 2,
    altitude: 1,
  })

  for (const [index, tier] of [
    { label: 'Low (classic look)' },
    { label: 'Medium (diffuse textures)' },
    { label: 'High (PBR textures)' },
  ].entries()) {
    const settings = await openSettingsTab(page, '3D View')
    const graphics = page.getByTestId('graphics-tier-select')
    if (index > 0) {
      await graphics.click()
      await pickFromMenu(page, tier.label)
    }
    await expect(graphics).toContainText(tier.label)
    if (tier.label !== 'Low (classic look)') {
      await expect(page.getByTestId('graphics-texture-status')).toHaveText(
        'Textures ready',
      )
    }
    await settings.getByRole('button', { name: 'Close settings' }).click()
    await waitForAppReady(page)
    await expectOutlineOnEverySide(page, uid, isYellow)
  }
})

test('conflicted pieces use the bold red band', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 })
  await page.goto(mapUrl(hexMap, ['1~4~3~0~fw', '1~4~3~0~g1']))
  await waitForAppReady(page)
  await setBirdsEye(page, 'Flat tiles', 'dark')
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().conflictedPieceCount),
    )
    .toBeGreaterThan(0)
  const conflictPiece = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 4,
    r: 3,
    altitude: 1,
  })
  const snapshot = await page.evaluate(() => window.__TEST__?.snapshot())
  expect(snapshot?.unsupportedPieceUIDs).toContain(conflictPiece)
  expect(snapshot?.problemOutlineUIDs).toContain(conflictPiece)
  await expectOutlineOnEverySide(page, conflictPiece, isRed)
  expect(isRed((await samplePieceCenters(page, [conflictPiece]))[0])).toBe(
    false,
  )
})
