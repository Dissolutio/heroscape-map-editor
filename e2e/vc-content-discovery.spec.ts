import { Pieces } from '../src/types'
import { terrainSetsByShortID } from '../src/data/terrainSets'
import { buildDock, openBuildPicker } from './build-tools'
import { openDrawer } from './drawer'
import { FIXTURE_HEX_MAP } from './fixture-map'
import { expect, mapUrl, test, waitForAppReady } from './fixtures'
import { openSettingsTab } from './settings'

const VC_MAP = {
  ...FIXTURE_HEX_MAP,
  id: 'e2e-vc-content-discovery',
  width: 12,
  length: 10,
}
const VC_MAP_URL = mapUrl(VC_MAP, [`0~4~0~0~${Pieces.voidMat}`])

test('the piece picker exposes Void and Pylons where its pieces are hidden', async ({
  page,
}) => {
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)

  const dock = buildDock(page)
  await dock.getByRole('button', { name: 'Ship and gear' }).click()
  const includeVC = dock.getByRole('checkbox', {
    name: 'Include VC unit/terrain data',
  })
  await expect(includeVC).not.toBeChecked()
  const voidMat = dock.getByRole('button', {
    name: 'Void Mat',
    exact: true,
  })
  await expect(voidMat).toHaveCount(0)
  await includeVC.click()
  await expect(voidMat).toBeVisible()
  await expect(includeVC).toHaveCount(0)
})

test('the personal inventory switch reveals community sets and pieces', async ({
  page,
}) => {
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Personal Inventory' }).click()

  const dialog = page.getByRole('dialog', { name: 'Edit Personal Inventory' })
  const includeVC = dialog.getByRole('checkbox', {
    name: 'Include VC unit/terrain data',
  })
  await expect(includeVC).not.toBeChecked()
  await expect(
    dialog.getByRole('button', { name: 'Add one Void and Pylons set' }),
  ).toHaveCount(0)

  await includeVC.click()
  await expect(
    dialog.getByRole('button', { name: 'Add one Void and Pylons set' }),
  ).toBeVisible()
  await expect(
    dialog.getByRole('spinbutton', { name: 'Void Mat' }),
  ).toBeVisible()
  await expect(includeVC).toHaveCount(0)
})

test('Settings keeps the VC switch available to turn content off', async ({
  page,
}) => {
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)

  const settings = await openSettingsTab(page, 'General')
  const includeVC = settings.getByRole('checkbox', {
    name: 'Include VC unit/terrain data',
  })
  await expect(includeVC).not.toBeChecked()
  await includeVC.check()
  await expect(includeVC).toBeChecked()
  await includeVC.uncheck()
  await expect(includeVC).not.toBeChecked()
  await settings.getByRole('button', { name: 'Close settings' }).click()

  // Both the search and the family with those pieces offer it.
  const dock = await openBuildPicker(page)
  await expect(
    dock.getByRole('checkbox', { name: 'Include VC unit/terrain data' }),
  ).toBeVisible()
  await dock.getByRole('button', { name: 'Ship and gear' }).click()
  await expect(
    dock.getByRole('checkbox', { name: 'Include VC unit/terrain data' }),
  ).toBeVisible()
})

test('the Sets to build dialog updates recommendations and shows full set names', async ({
  page,
}) => {
  await page.goto(VC_MAP_URL)
  await waitForAppReady(page)
  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Map Details' }).click()
  await page.getByRole('button', { name: 'Sets to build this map' }).click()

  const dialog = page.getByRole('dialog', { name: 'Sets to build this map' })
  const includeVC = dialog.getByRole('checkbox', {
    name: 'Include VC unit/terrain data',
  })
  await expect(includeVC).toHaveCount(0)
  await expect(dialog.getByText(/Void and Pylons/).first()).toBeVisible()
  const text = await dialog.innerText()
  for (const { abbreviation } of Object.values(terrainSetsByShortID)) {
    expect(text).not.toMatch(new RegExp(`\\b${abbreviation}\\b`))
  }
})

test('objective marker names reveal community units without losing input', async ({
  page,
}) => {
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  await page.keyboard.press('m')

  const nameInput = page.getByRole('combobox', {
    name: 'Objective marker name',
  })
  const markerControls = page.locator('[data-slot="card"]').filter({
    has: nameInput,
  })
  const includeVC = markerControls.getByRole('checkbox', {
    name: 'Include VC unit/terrain data',
  })
  await expect(
    page.getByRole('checkbox', { name: 'Include VC unit/terrain data' }),
  ).toHaveCount(1)
  if (await includeVC.isChecked()) await includeVC.uncheck()
  await expect(includeVC).not.toBeChecked()
  await nameInput.fill('Hro')
  await expect(
    page.getByRole('option', { name: 'Hrognak (1.0)', exact: true }),
  ).toHaveCount(0)

  await includeVC.click()
  await expect(includeVC).toHaveCount(0)
  await expect(nameInput).toHaveValue('Hro')
  await nameInput.click()
  await expect(
    page.getByRole('option', { name: 'Hrognak (1.0)', exact: true }),
  ).toBeVisible()
})

test('map inventory and pieces grid can reveal community pieces', async ({
  page,
}) => {
  await page.goto(VC_MAP_URL)
  await waitForAppReady(page)
  await openDrawer(page)
  await page.getByRole('button', { name: 'View Map Inventory' }).click()

  const inventoryDialog = page.getByRole('dialog', {
    name: 'View Map Inventory',
  })
  const inventorySwitch = inventoryDialog.getByRole('checkbox', {
    name: 'Include VC unit/terrain data',
  })
  await expect(inventorySwitch).toHaveCount(0)
  await expect(
    inventoryDialog.getByRole('button', { name: 'Set Void Mat as pen mode' }),
  ).toBeVisible()
  await inventoryDialog.getByRole('button', { name: 'Close' }).click()

  await openDrawer(page)
  await page.getByRole('button', { name: 'View Pieces Grid' }).click()
  const gridDialog = page.getByRole('dialog', { name: /Pieces Grid/ })
  const gridSwitch = gridDialog.getByRole('checkbox', {
    name: 'Include VC unit/terrain data',
  })
  await expect(gridSwitch).toHaveCount(0)
  await expect(
    gridDialog.getByText('Void Mat', { exact: true }).first(),
  ).toBeVisible()
})

test('the collection adaptation dialog can reveal community obstacles', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('pieceInventory', JSON.stringify({ g1: 1 }))
  })
  await page.goto(mapUrl(VC_MAP, [`0~4~4~0~${Pieces.twoWayPylon}`]))
  await waitForAppReady(page)
  await openDrawer(page)
  await page.getByRole('button', { name: 'Adapt to my Collection' }).click()

  const dialog = page.getByRole('dialog', {
    name: 'Adapt to my Collection',
  })
  const includeVC = dialog.getByRole('checkbox', {
    name: 'Include VC unit/terrain data',
  })
  await expect(includeVC).toHaveCount(0)
  await expect(dialog.getByText('Two-Way Pylon', { exact: true })).toBeVisible()
})
