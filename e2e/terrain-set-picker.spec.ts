import { openDrawer } from './drawer'
import { expect, test, waitForAppReady } from './fixtures'

test('three taps pick terrain sets and persist through map creation and edit', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  await openDrawer(page)
  await page.getByRole('button', { name: 'Create New Map' }).click()

  const createDialog = page.getByRole('dialog', { name: 'New Map' })
  await expect(createDialog.getByRole('spinbutton')).toHaveCount(0)
  await expect(createDialog.getByText(/\b(AoA|RotV)\b/)).toHaveCount(0)
  await createDialog
    .getByRole('button', {
      name: 'Add one Age of Annihilation, 0 selected',
    })
    .click()
  await createDialog.getByRole('button', { name: 'Community' }).click()
  await createDialog
    .getByRole('button', { name: 'Add one Void and Pylons, 0 selected' })
    .click()
  await expect(
    createDialog.getByRole('checkbox', {
      name: 'Include VC unit/terrain data',
    }),
  ).toHaveCount(0)
  await createDialog
    .getByRole('button', { name: 'Create', exact: true })
    .click()
  await waitForAppReady(page)

  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Map Details' }).click()
  const editDialog = page.getByRole('dialog', { name: 'Edit Map' })
  await expect(
    editDialog.getByRole('button', {
      name: 'Show Age of Annihilation, 1 selected',
    }),
  ).toBeVisible()
  await expect(
    editDialog.getByRole('button', {
      name: 'Show Void and Pylons, 1 selected',
    }),
  ).toBeVisible()
  await editDialog
    .getByRole('button', { name: 'Crop or replace picture' })
    .click()
  const cropDialog = page.getByRole('dialog', { name: 'Crop map picture' })
  await expect(cropDialog).toBeVisible()
  await cropDialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(cropDialog).toBeHidden()
  await expect(
    editDialog.getByRole('button', {
      name: 'Show Age of Annihilation, 1 selected',
    }),
  ).toBeVisible()
  await editDialog.getByRole('button', { name: 'Community' }).click()
  await expect(
    editDialog.getByRole('checkbox', {
      name: 'Include VC unit/terrain data',
    }),
  ).toHaveCount(0)
  await editDialog
    .getByRole('textbox', { name: 'Map Title' })
    .fill('Picker map')
  await editDialog.getByRole('button', { name: 'Submit' }).click()
  await expect(page.getByRole('dialog', { name: 'Edit Map' })).toBeHidden()
  await openDrawer(page)
  await page.getByRole('button', { name: 'Edit Map Details' }).click()
  await expect(
    page
      .getByRole('dialog', { name: 'Edit Map' })
      .getByRole('textbox', { name: 'Map Title' }),
  ).toHaveValue('Picker map')
})

test('copies, cross-era picks, clear, and cancel stay local', async ({
  page,
}) => {
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  await openDrawer(page)
  await page.getByRole('button', { name: 'Create New Map' }).click()

  let dialog = page.getByRole('dialog', { name: 'New Map' })
  const ageOfAnnihilation = dialog.getByRole('button', {
    name: 'Add one Age of Annihilation, 0 selected',
  })
  await ageOfAnnihilation.click()
  await dialog
    .getByRole('button', { name: 'Add one Age of Annihilation, 1 selected' })
    .click()
  await dialog
    .getByRole('button', { name: 'Remove one Age of Annihilation, 2 selected' })
    .click()
  await expect(
    dialog.getByRole('button', {
      name: 'Remove one Age of Annihilation, 1 selected',
    }),
  ).toBeFocused()
  await dialog
    .getByRole('button', { name: 'Remove one Age of Annihilation, 1 selected' })
    .click()
  await expect(
    dialog.getByRole('button', {
      name: 'Add one Age of Annihilation, 0 selected',
    }),
  ).toBeFocused()
  await dialog
    .getByRole('button', { name: 'Add one Age of Annihilation, 0 selected' })
    .click()
  await expect(
    dialog.getByRole('button', {
      name: 'Show Age of Annihilation, 1 selected',
    }),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Classic' }).click()
  await dialog
    .getByRole('button', { name: 'Add one Rise of the Valkyrie, 0 selected' })
    .click()
  await dialog
    .getByRole('button', { name: 'Show Rise of the Valkyrie, 1 selected' })
    .click()
  await expect(
    dialog.getByRole('button', { name: 'Classic, chosen era' }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(
    dialog.getByRole('button', {
      name: 'Add one Rise of the Valkyrie, 1 selected',
    }),
  ).toBeFocused()
  await dialog.getByRole('button', { name: 'Clear' }).click()
  await expect(
    dialog.getByRole('button', { name: 'Classic, chosen era' }),
  ).toBeFocused()
  await expect(
    dialog.getByText('No limits. Tap the sets you want to build with.'),
  ).toBeVisible()

  await dialog.getByRole('button', { name: 'Community' }).click()
  const vcSwitch = dialog.getByRole('checkbox', {
    name: 'Include VC unit/terrain data',
  })
  await vcSwitch.click()
  await expect(vcSwitch).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Limit by something else' }).click()
  await dialog.getByRole('button', { name: 'My inventory' }).click()
  await expect(dialog.getByText('My inventory is active.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()

  await openDrawer(page)
  await page.getByRole('button', { name: 'Create New Map' }).click()
  dialog = page.getByRole('dialog', { name: 'New Map' })
  await expect(
    dialog.getByText('No limits. Tap the sets you want to build with.'),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Community' }).click()
  await expect(
    dialog.getByRole('checkbox', {
      name: 'Include VC unit/terrain data',
    }),
  ).not.toBeChecked()
  await expect(dialog.getByText('My inventory is active.')).toHaveCount(0)
  await expect(
    dialog.getByRole('button', { name: 'Limit by something else' }),
  ).toBeVisible()
})

test('picker fits a 360px phone viewport without horizontal overflow', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 844 })
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  await openDrawer(page)
  await page.getByRole('button', { name: 'Create New Map' }).click()

  const dialog = page.getByRole('dialog', { name: 'New Map' })
  await expect(
    dialog.getByRole('button', {
      name: 'Add one Organized Play Expeditions Kits Promo, 0 selected',
    }),
  ).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    )
    .toBe(true)
})
