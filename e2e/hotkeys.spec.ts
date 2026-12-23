import { openSettingsTab } from './settings'
import { buildDock, openBuildPicker, pickPieceByName } from './build-tools'
import { readFile } from 'node:fs/promises'
import {
  clickPiece,
  expect,
  findPieceUid,
  FIXTURE_URL,
  test,
  waitForAppReady,
  waitForPopupsClosed,
} from './fixtures'

const pieceRotation = async (page: Parameters<typeof waitForAppReady>[0]) => {
  const pieces = await page.evaluate(() => window.__TEST__?.listPieces())
  return pieces?.find((piece) => piece.inventoryID === 'g1')?.rotation
}

const cameraPose = async (page: Parameters<typeof waitForAppReady>[0]) =>
  page.evaluate(() => window.__TEST__?.cameraPose())

test('default obstacle hotkeys select Evergreen Tree, Ship, and Laur Wall', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)

  const dock = await openBuildPicker(page)
  for (const [family, piece, hint] of [
    ['Trees and plants', 'Evergreen Tree (10)', '[F]'],
    ['Ship and gear', 'Ship Wall', '[SHIFT+S]'],
    ['Fortress', 'Fortress Wall (Straight)', '[SHIFT+C]'],
  ]) {
    await dock.getByRole('button', { name: family, exact: true }).click()
    await expect(
      dock.getByRole('button', { name: piece, exact: true }),
    ).toContainText(hint)
  }
  await page.keyboard.press('Escape')
  // A closing menu can still take the next key as type-ahead.
  await waitForPopupsClosed(page)

  for (const [key, mode, pieceID] of [
    ['f', 'tr10', 'tr10'],
    ['Shift+s', 'sl', 'sl'],
    ['u', 'lwp', 'lwp'],
  ] as const) {
    await page.keyboard.press(key)
    await page.waitForFunction(
      ({ expectedMode, expectedPieceID }) => {
        const snapshot = window.__TEST__?.snapshot()
        return (
          snapshot?.activeMode === expectedMode &&
          snapshot.penMode === 'select' &&
          snapshot.activePieceID === expectedPieceID
        )
      },
      { expectedMode: mode, expectedPieceID: pieceID },
    )
    if (key === 'f') {
      await expect(
        dock.getByRole('button', { name: /Active Piece Evergreen Tree/ }),
      ).toContainText('Evergreen Tree (10)')
      await page.keyboard.press('2')
      await page.waitForFunction(
        () => window.__TEST__?.snapshot().activePieceID === 'tr11',
      )
      // The pen hotkey selects its own piece (Tree 10), like picking it in
      // the pen selector: the last action wins over the current size.
      await page.keyboard.press('f')
      await page.waitForFunction(
        () => window.__TEST__?.snapshot().activePieceID === 'tr10',
      )
      await page.keyboard.press('2')
      await page.waitForFunction(
        () => window.__TEST__?.snapshot().activePieceID === 'tr11',
      )
      await page.keyboard.press('1')
      await page.waitForFunction(
        () => window.__TEST__?.snapshot().activePieceID === 'tr10',
      )
    }
  }
})

test('hotkeys work right after choosing a pen mode with the mouse', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const penMode = buildDock(page).getByRole('button', { name: 'Build picker' })
  await pickPieceByName(page, 'Rock')
  await page.waitForFunction(() => window.__TEST__?.snapshot().penMode === 'r')
  await waitForAppReady(page)

  const cameraBefore = await cameraPose(page)
  await page.keyboard.press('ArrowUp')
  await expect.poll(() => cameraPose(page)).not.toEqual(cameraBefore)
  await expect(penMode).toHaveAttribute('aria-expanded', 'true')

  await page.keyboard.press('s')
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().activeMode === 's',
  )
})

test('hotkeys work right after converting terrain with the mouse', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)

  const grass = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, grass)

  const convertTerrain = page.getByRole('combobox', {
    name: 'Convert terrain',
  })
  const listbox = page.getByRole('listbox')

  await convertTerrain.focus()
  await page.keyboard.press('Enter')
  await expect(listbox).toBeVisible()
  await page.keyboard.press('Escape')
  await waitForPopupsClosed(page)
  await expect(convertTerrain).toBeFocused()

  await convertTerrain.click()
  await page.getByRole('option', { name: 'Sand' }).click()
  await waitForPopupsClosed(page)
  await expect(convertTerrain).not.toBeFocused()

  await page.keyboard.press('g')
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().activeMode === 'g',
  )
})

test('the pen mode selector works from the keyboard', async ({ page }) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const dock = buildDock(page)
  const penMode = dock.getByRole('button', { name: 'Build picker' })
  const picker = dock.getByRole('region', { name: 'Piece picker' })

  await penMode.press('Enter')
  await expect(picker).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(picker).toBeHidden()
  await expect(penMode).toBeFocused()

  await page.keyboard.press('Enter')
  await expect(picker).toBeVisible()
  await picker.getByRole('button', { name: 'Land', exact: true }).press('Enter')
  const sand = picker.getByRole('button', { name: 'Sand', exact: true })
  await sand.press('Enter')
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().activeMode === 's',
  )
  // Once under Recent, once under Solids.
  await expect(sand).toHaveCount(2)
  for (const tile of await sand.all()) await expect(tile).not.toBeFocused()
  await expect(penMode).not.toBeFocused()

  await page.keyboard.press('g')
  await page.waitForFunction(
    () => window.__TEST__?.snapshot().activeMode === 'g',
  )
})

test('inventory and terrain conversion hotkeys open their dialogs', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)

  await page.keyboard.press('k')
  const inventoryDialog = page.getByRole('dialog', {
    name: 'View Map Inventory',
  })
  await expect(inventoryDialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(inventoryDialog).toBeHidden()

  await page.keyboard.press('Shift+k')
  const convertDialog = page.getByRole('dialog', {
    name: 'Convert terrain',
  })
  await expect(convertDialog).toBeHidden()

  const grass = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, grass)
  await expect
    .poll(
      async () =>
        (await page.evaluate(() => window.__TEST__?.snapshot()))
          ?.selectedPieceIDs,
    )
    .toContain(grass)

  await page.keyboard.press('Shift+k')
  await expect(convertDialog).toBeVisible()
})

test('rebinds, exports, resets, and imports hotkeys', async ({ page }) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const cameraBefore = await cameraPose(page)
  await page.keyboard.press('ArrowUp')
  await waitForAppReady(page)
  expect(await cameraPose(page)).not.toEqual(cameraBefore)

  const pieceUID = await findPieceUid(page, {
    inventoryID: 'g1',
    q: 0,
    r: 2,
  })
  await clickPiece(page, pieceUID)

  await openSettingsTab(page, 'General')
  await page.getByRole('button', { name: 'Hotkeys' }).click()
  const dialog = page.getByRole('dialog', { name: 'Hotkeys' })
  const search = dialog.getByRole('textbox', { name: 'Search hotkeys' })
  const zoomRow = dialog.getByRole('group', {
    name: 'Zoom to map hotkey',
  })
  await zoomRow.getByRole('button', { name: 'Change' }).click()
  await page.keyboard.press('l')
  await dialog.getByRole('button', { name: 'Swap' }).click()
  await search.fill('L')
  await expect(zoomRow).toBeVisible()
  await expect(zoomRow).toContainText('L')
  await search.fill('Lava')
  await expect(
    dialog.getByRole('group', { name: 'Lava field hotkey' }),
  ).toBeVisible()
  await search.fill('')

  const rotateRow = dialog.getByRole('group', {
    name: 'Rotate clockwise hotkey',
  })
  await rotateRow.getByRole('button', { name: 'Change' }).click()
  await page.keyboard.down('Shift')
  await page.keyboard.down('Control')
  const recordingAlert = dialog.getByRole('alert').first()
  await expect(recordingAlert).toContainText('Shift + Ctrl + …')
  await page.keyboard.down('K')
  await expect(recordingAlert).toContainText('Shift + Ctrl + K')
  await page.keyboard.up('K')
  await expect(recordingAlert).toContainText(
    'Rotate clockwise: Shift + Ctrl + K',
  )
  await page.keyboard.up('Control')
  await page.keyboard.up('Shift')

  await rotateRow.getByRole('button', { name: 'Change' }).click()
  await page.keyboard.press('Alt+Q')
  await expect(rotateRow).toContainText('Alt + Q')
  await dialog.getByRole('button', { name: 'Close' }).click()

  const initialRotation = await pieceRotation(page)
  await page.keyboard.press('q')
  await expect.poll(() => pieceRotation(page)).toBe(initialRotation)
  await page.keyboard.press('Alt+Q')
  await waitForAppReady(page)
  await expect
    .poll(() => pieceRotation(page))
    .toBe(((initialRotation ?? 0) + 1) % 6)

  await openSettingsTab(page, 'General')
  await page.getByRole('button', { name: 'Hotkeys' }).click()
  const openDialog = page.getByRole('dialog', { name: 'Hotkeys' })
  const downloadPromise = page.waitForEvent('download')
  await openDialog.getByRole('button', { name: 'Export hotkeys' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('hexoscape-hotkeys.json')
  const downloadPath = await download.path()
  if (!downloadPath) throw new Error('Hotkey download did not complete')
  const hotkeyFile = await readFile(downloadPath)

  const resetAllButton = openDialog.getByRole('button', {
    name: 'Reset all hotkeys',
  })
  await resetAllButton.click()
  const resetConfirm = page.getByRole('dialog', {
    name: 'Reset all hotkeys?',
  })
  await expect(resetConfirm).toBeVisible()
  await expect(resetConfirm).toContainText('3 custom hotkeys')
  await resetConfirm.getByRole('button', { name: 'Cancel' }).click()
  await expect(
    openDialog.getByRole('group', { name: 'Rotate clockwise hotkey' }),
  ).toContainText('Alt + Q')
  await expect(
    openDialog.getByRole('group', { name: 'Zoom to map hotkey' }),
  ).toContainText('L')

  await resetAllButton.click()
  const resetAnywayConfirm = page.getByRole('dialog', {
    name: 'Reset all hotkeys?',
  })
  await resetAnywayConfirm.getByRole('button', { name: 'Reset anyway' }).click()
  await expect(openDialog.getByRole('alert')).toContainText(
    'Hotkeys reset to defaults',
  )
  await expect(
    openDialog.getByRole('group', { name: 'Rotate clockwise hotkey' }),
  ).toContainText('Q')
  await expect
    .poll(() =>
      page.evaluate(() => {
        const settings = JSON.parse(localStorage.getItem('settings') ?? '{}')
        return settings.values?.hotkeyOverrides
      }),
    )
    .toBeUndefined()
  await resetAllButton.click()
  await expect(
    page.getByRole('dialog', { name: 'Reset all hotkeys?' }),
  ).not.toBeVisible()
  await openDialog.getByRole('button', { name: 'Close' }).click()

  const beforeDefaultRotation = await pieceRotation(page)
  await page.keyboard.press('q')
  await waitForAppReady(page)
  await expect
    .poll(() => pieceRotation(page))
    .toBe(((beforeDefaultRotation ?? 0) + 1) % 6)

  await openSettingsTab(page, 'General')
  await page.getByRole('button', { name: 'Hotkeys' }).click()
  const importDialog = page.getByRole('dialog', { name: 'Hotkeys' })
  await importDialog.getByLabel('Import hotkeys file').setInputFiles({
    name: 'hexoscape-hotkeys.json',
    mimeType: 'application/json',
    buffer: hotkeyFile,
  })
  const importedRotateRow = importDialog.getByRole('group', {
    name: 'Rotate clockwise hotkey',
  })
  await expect(importedRotateRow).toContainText('Alt + Q')
  await importDialog.getByRole('button', { name: 'Close' }).click()

  const afterImportRotation = await pieceRotation(page)
  await page.keyboard.press('q')
  await expect.poll(() => pieceRotation(page)).toBe(afterImportRotation)
  await page.keyboard.press('Alt+Q')
  await waitForAppReady(page)
  await expect
    .poll(() => pieceRotation(page))
    .toBe(((afterImportRotation ?? 0) + 1) % 6)

  await openSettingsTab(page, 'General')
  await page.getByRole('button', { name: 'Hotkeys' }).click()
  const downloadResetDialog = page.getByRole('dialog', { name: 'Hotkeys' })
  await downloadResetDialog
    .getByRole('button', { name: 'Reset all hotkeys' })
    .click()
  const downloadResetConfirm = page.getByRole('dialog', {
    name: 'Reset all hotkeys?',
  })
  await expect(downloadResetConfirm).toContainText('3 custom hotkeys')
  const resetDownloadPromise = page.waitForEvent('download')
  await downloadResetConfirm
    .getByRole('button', { name: 'Download and reset' })
    .click()
  const resetDownload = await resetDownloadPromise
  expect(resetDownload.suggestedFilename()).toBe('hexoscape-hotkeys.json')
  await expect(downloadResetDialog.getByRole('alert')).toContainText(
    'Hotkeys reset to defaults',
  )
  await expect(
    downloadResetDialog.getByRole('group', {
      name: 'Rotate clockwise hotkey',
    }),
  ).toContainText('Q')
})
