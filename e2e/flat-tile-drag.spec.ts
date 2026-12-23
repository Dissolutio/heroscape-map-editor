import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  expect,
  mapUrl,
  saveEvidence,
  setPen,
  test,
  waitForAppReady,
} from './fixtures'
import { openSettingsTab } from './settings'

const URL = mapUrl(
  { ...FIXTURE_HEX_MAP, id: 'e2e-flat-tile-drag', name: 'Flat Tile Drag' },
  [],
)

test('the Active Piece flat symbol is visible while pulled and keeps its label when turned by a second touch', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(URL)
  await waitForAppReady(page)
  const settings = await openSettingsTab(page, '3D View')
  await settings.getByRole('combobox', { name: 'Camera mode' }).click()
  await page.getByRole('option', { name: "Bird's eye" }).click()
  await settings.getByRole('combobox', { name: "Bird's eye look" }).click()
  await page.getByRole('option', { name: 'Flat tiles' }).click()
  await settings.getByRole('button', { name: 'Close settings' }).click()
  await waitForAppReady(page)

  const flatSymbols = () =>
    page.evaluate(() => window.__TEST__?.snapshot().drag?.flatTileSymbols ?? [])
  const families = [
    'g1',
    'tr12',
    'm7',
    'o3',
    'rs2',
    'lwl',
    'cws',
    'fb',
    'sl',
    'y0',
    'z1',
  ]
  const canvas = page.locator('canvas').first()
  const canvasBounds = await canvas.boundingBox()
  if (!canvasBounds) throw new Error('Map canvas is not visible')

  for (const inventoryID of families) {
    await setPen(page, inventoryID, 0)
    const activePiece = page
      .getByRole('button', { name: /^Active Piece / })
      .first()
    const bounds = await activePiece.boundingBox()
    if (!bounds) throw new Error(`Active Piece ${inventoryID} is not visible`)
    const x = bounds.x + bounds.width / 2
    const y = bounds.y + bounds.height / 2
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 12)

    const recipe = await page.evaluate(
      (id) => window.__TEST__?.flatTileRecipe(id) ?? null,
      inventoryID,
    )
    if (!recipe) {
      throw new Error(`No flat-tile recipe for ${inventoryID}`)
    }
    await expect.poll(flatSymbols).toContainEqual(
      expect.objectContaining({
        inventoryID,
        fillColor: recipe.fillColor,
        borderColor: recipe.borderColor,
        decorations: recipe.decorations,
        labels: recipe.labels,
      }),
    )

    if (inventoryID === 'tr12') {
      const initialRotation = (await flatSymbols())[0]?.rotation
      await page.evaluate(() =>
        window.dispatchEvent(
          new PointerEvent('pointerdown', {
            pointerId: 2,
            pointerType: 'touch',
            isPrimary: false,
            bubbles: true,
          }),
        ),
      )
      await expect
        .poll(async () => (await flatSymbols())[0]?.rotation)
        .toBe((initialRotation! + 1) % 6)
    }

    await page.mouse.move(
      canvasBounds.x + canvasBounds.width / 2,
      canvasBounds.y + canvasBounds.height / 2,
    )
    await expect
      .poll(flatSymbols)
      .toContainEqual(expect.objectContaining({ inventoryID }))
    if (['tr12', 'y0', 'cws'].includes(inventoryID)) {
      await saveEvidence(page, `flat-tile-drag-${inventoryID}`, {
        fullPage: true,
      })
    }
    await page.keyboard.press('Escape')
    await page.mouse.up()
  }
})
