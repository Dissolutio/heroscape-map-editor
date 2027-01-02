import { test, expect } from '@playwright/test'
import { mapUrl, waitForAppReady, clickPiece, findPieceUid } from './fixtures'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import { openDrawer } from './drawer'

const url = mapUrl(FIXTURE_HEX_MAP, [
  ...FIXTURE_PIECE_IDS,
  '1~0~2~0~z1',
  '1~2~2~0~z3',
  '2~1~2~0~y0',
  '1~1~3~0~y0',
])

test('Analyze links glyphs, start spaces and the report without editing the map', async ({
  page,
}) => {
  await page.goto(url)
  await waitForAppReady(page)
  const uid = await findPieceUid(page, { inventoryID: 'y0', q: 1, r: 3 })
  await clickPiece(page, uid)
  const snapshot = () => page.evaluate(() => window.__TEST__?.snapshot())
  const before = await snapshot()
  expect(before?.selectedPieceIDs).toEqual([uid])
  await page.keyboard.press('Alt+a')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Analyze Map')
  await dialog.getByRole('navigation').getByText('Glyph access').click()
  await dialog.getByRole('button', { name: /^B Player 1 · 1 hex/ }).click()
  await expect(dialog.locator('svg g[aria-pressed=true]')).toHaveCount(2)
  await dialog.getByRole('button', { name: /^Glyph A/ }).click()
  await expect(dialog).toContainText('A · Deployment options')
  await dialog.getByRole('spinbutton').fill('1')
  await dialog.getByRole('button', { name: /Player 1.*0 \/ 1/ }).click()
  await expect(dialog.locator('svg g[aria-pressed=true]')).toHaveCount(1)
  await page.keyboard.press('Delete')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  expect((await snapshot())?.selectedPieceIDs).toEqual(before?.selectedPieceIDs)
  expect((await snapshot())?.pieceCount).toEqual(before?.pieceCount)
  await page.keyboard.press('Alt+a')
  await expect(dialog).toContainText('A · Deployment options')
  await expect(dialog.getByRole('spinbutton')).toHaveValue('1')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await page.keyboard.press('Delete')
  await page.keyboard.press('Alt+a')
  await expect(dialog).toContainText('Horizontal hex distance')
  await expect(dialog).not.toContainText('Deployment options')
  await expect(dialog.locator('svg g[aria-pressed=true]')).toHaveCount(0)
})

test('phone report opens from Map menu and expands the preview', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(url)
  await waitForAppReady(page)
  const drawer = await openDrawer(page)
  await drawer.getByText('Analyze Map').click()
  const dialog = page.getByRole('dialog', { name: /Analyze Map/ })
  await expect(dialog).toContainText('Glyph access')
  await dialog.getByRole('combobox').selectOption('Start zones')
  await dialog.getByRole('button', { name: /Closest starts · 2/ }).click()
  await expect(dialog.locator('svg g[aria-pressed=true]')).toHaveCount(2)
  await dialog.getByLabel('Expand map').click()
  await dialog.getByLabel('Zoom in').click()
  await dialog.getByLabel('Fit map').click()
  await dialog.getByLabel('Restore report').click()
  await dialog.getByLabel('Close', { exact: true }).click()
  await expect(dialog).toHaveCount(0)
})

test('multiplayer filters affect glyph comparisons and every pair remains inspectable', async ({
  page,
}) => {
  await page.goto(
    mapUrl(FIXTURE_HEX_MAP, [
      ...FIXTURE_PIECE_IDS,
      '0~3~2~0~g1',
      '1~0~2~0~z1',
      '1~2~2~0~z2',
      '1~1~3~0~z3',
      '1~3~2~0~z4',
      '2~1~2~0~y0',
    ]),
  )
  await waitForAppReady(page)
  await page.keyboard.press('Alt+a')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Spread')).toBeVisible()
  for (const name of ['Player 3', 'Player 4'])
    await dialog.getByRole('checkbox', { name }).uncheck()
  await expect(dialog.getByText('Equal')).toBeVisible()
  await dialog.getByRole('button', { name: /^Glyph A/ }).press('Enter')
  await expect(dialog.locator('svg g[aria-pressed=true]')).toHaveCount(3)
  await dialog.getByRole('navigation').getByText('Start zones').click()
  await dialog.getByRole('button', { name: /Player 1 to Player 4 · 3/ }).click()
  await expect(dialog.locator('svg g[aria-pressed=true]')).toHaveCount(2)
})

test('range-only presets trace attacks, swap sides and remember independent settings', async ({
  page,
}) => {
  await page.goto(url)
  await waitForAppReady(page)
  await page.keyboard.press('Alt+a')
  const dialog = page.getByRole('dialog')
  const button = (name: string) =>
    dialog.getByRole('button', { name, exact: true })
  await button('Ranged threat').click()
  await expect(dialog.getByText('Krav Maga Agents')).toBeVisible()
  await expect(dialog.getByText('Range only')).toBeVisible()
  await dialog.getByLabel('Move', { exact: true }).fill('0')
  await dialog.getByLabel('Count firing positions per space').check()
  await button('Pick start').click()
  await button('Start at 0,2').click()
  await expect(dialog.getByLabel('Deploy from')).toHaveValue('0,2')
  await button('Target 2,2').click()
  await expect(dialog.locator('svg line')).toHaveCount(1)
  await button('Pick firing hex').click()
  await button('Fire from 0,2').click()
  await expect(dialog.getByText('From 0,2')).toBeVisible()
  await button('Zelrig').click()
  await expect(dialog.getByLabel('Move', { exact: true })).toHaveValue('6')
  await button('Show worst attack').click()
  await expect(dialog.getByText(/1 hit/)).toBeVisible()
  await button('Show all attacks').click()
  await expect(dialog.locator('svg line')).toHaveCount(0)
  await button('Swap sides').click()
  await expect(dialog.getByLabel('Attacker')).toHaveValue('z3')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Alt+a')
  await expect(dialog.getByLabel('Attacker')).toHaveValue('z3')
  await button('Ranged threat').click()
  await expect(dialog.getByLabel('Move', { exact: true })).toHaveValue('0')
  await button('Reset preset').click()
  await expect(dialog.getByLabel('Move', { exact: true })).toHaveValue('6')
})

test('Zelrig shows a full cluster on a phone and keeps the warning when expanded', async ({
  page,
}) => {
  const ids: string[] = []
  for (let r = 0; r < 8; r++)
    for (let x = 0; x < 17; x++) {
      const coord = [x - Math.floor(r / 2), r, 0].join('~')
      ids.push(`0~${coord}~g1`)
      if (x < 3 || x >= 14) ids.push(`1~${coord}~${x < 3 ? 'z1' : 'z3'}`)
    }
  await page.goto(mapUrl({ ...FIXTURE_HEX_MAP, width: 17, length: 8 }, ids))
  await waitForAppReady(page)
  await page.keyboard.press('Alt+a')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Zelrig' }).click()
  await expect(
    dialog.getByText('Most hit at once').locator('..'),
  ).toContainText('7')
  await dialog.getByLabel('Terrain-aware movement').check()
  await expect(dialog.getByText(/Height 11 clearance/)).toBeVisible()
  await expect(dialog.getByText(/No valid two-space deployment/)).toHaveCount(0)
  await dialog
    .getByLabel('Double-space figure first hex')
    .selectOption({ index: 1 })
  await dialog
    .getByLabel('Double-space figure second hex')
    .selectOption({ index: 2 })
  await expect(dialog.getByText(/Choose adjacent defending hexes/)).toHaveCount(
    0,
  )
  await dialog.getByLabel('Check line of sight').check()
  await expect(dialog.getByRole('status')).toContainText('Sight checked', {
    timeout: 30000,
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await dialog.getByRole('button', { name: 'Show worst attack' }).click()
  await dialog.getByLabel('Expand map').click()
  await expect(dialog.getByText('Line of sight estimated')).toBeInViewport()
  await expect(dialog.getByText(/hit.*Clear ray/)).toBeInViewport()
})

test('Movement and glyph races distinguish crossing water, flying and missing land', async ({
  page,
}) => {
  await page.goto(
    mapUrl(FIXTURE_HEX_MAP, [
      '0~0~2~0~g1',
      '0~1~2~0~w1',
      '0~2~2~0~g1',
      '0~4~2~0~g1',
      '1~0~2~0~z1',
      '1~4~2~0~z3',
      '1~2~2~0~y0',
    ]),
  )
  await waitForAppReady(page)
  await page.keyboard.press('Alt+a')
  const dialog = page.getByRole('dialog')
  const button = (name: string) =>
    dialog.getByRole('button', { name, exact: true })
  await button('Movement').click()
  await button('Space 0,2 level 1').click()
  await button('Space 2,2 level 1').click()
  await expect(dialog.getByText(/Water stop/)).toBeVisible()
  await expect(dialog.getByText(/3 points · 2 activations/)).toBeVisible()
  await button('Space 4,2 level 1').click()
  await expect(
    dialog.getByText(/Unreachable with this profile/).first(),
  ).toBeVisible()
  await dialog
    .getByRole('combobox', { name: 'Movement', exact: true })
    .selectOption('Flying')
  await expect(dialog.getByText(/4 points · 1 activation/)).toBeVisible()
  await button('Glyph access').click()
  await dialog.getByLabel('Measure').selectOption('turns')
  await dialog
    .getByRole('combobox', { name: 'Movement', exact: true })
    .selectOption('Walking')
  await expect(dialog.getByText('Unreachable', { exact: true })).toBeVisible()
  await button('A Player 1 · 2 activations').click()
  await expect(dialog.locator('svg polyline')).toHaveCount(4)
  await dialog.getByLabel('Measure').selectOption('points')
  await expect(button('A Player 1 · 3 points')).toBeVisible()
  await button('Ranged threat').click()
  await dialog.getByLabel('Terrain-aware movement').check()
  await button('Pick firing hex').click()
  await expect(button('Fire from 1,2')).toBeVisible()
  await expect(button('Fire from 2,2')).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await dialog
    .getByRole('combobox', { name: 'Report section', exact: true })
    .selectOption('Movement')
  await button('Space 2,2 level 1').click()
  await expect(button('Space 2,2 level 1').locator('text')).toHaveText('2')
  await dialog.getByLabel('Expand map').click()
  await expect(dialog.getByText(/Route in yellow/)).toBeInViewport()
})

test('double-space movement selects both halves and inspects a destination', async ({
  page,
}) => {
  await page.goto(
    mapUrl(FIXTURE_HEX_MAP, [
      '0~0~2~0~g1',
      '0~1~2~0~g1',
      '0~2~2~0~g1',
      '0~3~2~0~g1',
    ]),
  )
  await waitForAppReady(page)
  await page.keyboard.press('Alt+a')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Double-space movement' }).click()
  await dialog
    .getByLabel('Leading start')
    .selectOption({ label: '(1,2) level 1' })
  await dialog
    .getByLabel('Trailing start')
    .selectOption({ label: '(0,2) level 1' })
  await expect(dialog.getByText(/reachable orientations/)).toBeVisible()
  await dialog
    .getByLabel('Destination orientation')
    .selectOption({ label: '(3,2) level 1 / (2,2) level 1 · turn 1' })
  await expect(
    dialog.getByText('1 activation · 2 movement points'),
  ).toBeVisible()
  await expect(
    dialog.getByRole('img', { name: 'Double-space movement map' }),
  ).toBeVisible()
})

test('line of sight offers a readable result, space list and persists selections', async ({
  page,
}) => {
  await page.goto(
    mapUrl(FIXTURE_HEX_MAP, [
      '0~0~2~0~g1',
      '0~1~2~0~g1',
      '0~2~2~0~g1',
      '1~1~2~0~r1',
      '2~1~2~0~r1',
      '3~1~2~0~r1',
      '4~1~2~0~r1',
      '5~1~2~0~r1',
    ]),
  )
  await waitForAppReady(page)
  await page.keyboard.press('Alt+a')
  const dialog = page.getByRole('dialog')
  await dialog
    .getByRole('button', { name: 'Line of sight', exact: true })
    .click()
  await dialog
    .getByRole('combobox', { name: 'Observer', exact: true })
    .selectOption({ label: '(0,2) level 1' })
  await dialog
    .getByRole('combobox', { name: 'Target', exact: true })
    .selectOption({ label: '(2,2) level 1' })
  await expect(dialog.getByRole('status').first()).toContainText('Blocked')
  await expect(dialog.getByRole('status').first()).toContainText('level')
  await dialog.getByLabel('Target height').fill('12')
  await expect(dialog.getByRole('status').first()).toContainText('Visible')
  await dialog.getByLabel('Check every target space').check()
  await expect(dialog.getByText('Results by space')).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: /\(2,2\).*Visible/ }),
  ).toBeVisible()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Alt+a')
  await expect(dialog.getByRole('status').first()).toContainText('Visible')
  await expect(dialog.getByLabel('Target height')).toHaveValue('12')
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(
    dialog.getByRole('combobox', { name: 'Report section' }),
  ).toHaveValue('Line of sight')
  await expect(dialog.getByRole('status').first()).toContainText('Visible')
})

test('sight filters Krav and Zelrig targets and exposes readable results', async ({
  page,
}) => {
  const hexes = [
    '0~0~2~0~g1',
    '0~1~2~0~g1',
    '0~2~2~0~g1',
    '0~3~2~0~g1',
    '0~4~2~0~g1',
    '0~0~3~0~g1',
    ...Array.from({ length: 12 }, (_, i) => `${i + 1}~2~2~0~r1`),
    '1~0~2~0~z1',
    '1~4~2~0~z3',
    '1~3~2~0~z3',
    '1~0~3~0~z3',
  ]
  await page.goto(mapUrl(FIXTURE_HEX_MAP, hexes))
  await waitForAppReady(page)
  await page.keyboard.press('Alt+a')
  const dialog = page.getByRole('dialog')
  const button = (name: string) =>
    dialog.getByRole('button', { name, exact: true })
  await button('Ranged threat').click()
  await dialog.getByLabel('Move', { exact: true }).fill('0')
  await dialog.getByLabel('Check line of sight').check()
  await expect(dialog.getByRole('status')).toContainText('Sight checked')
  await dialog.getByText('Direct target results').click()
  await expect(dialog.getByText(/Target 4,2 · Blocked/)).toBeVisible()
  await dialog.getByRole('button', { name: /Target 0,3 · 1 clear/ }).click()
  await expect(dialog.getByText(/Clear ray from level/)).toBeVisible()
  await expect(dialog.locator('svg line')).toHaveCount(1)
  await dialog.getByText('Firing positions for selected target').click()
  await dialog.getByRole('button', { name: 'Firing position 0,2' }).click()
  await expect(dialog.getByRole('status')).toContainText('Sight checked')
  await dialog.getByLabel('Target height', { exact: true }).fill('30')
  await expect(dialog.getByRole('status')).toContainText('Sight checked')
  await expect(
    dialog.getByRole('button', { name: /Target 4,2 · 1 clear/ }),
  ).toBeVisible()
  await dialog.getByLabel('Terrain-aware movement').check()
  await expect(dialog.getByRole('status')).toContainText('Sight checked')
  await button('Zelrig').click()
  await dialog.getByLabel('Move', { exact: true }).fill('0')
  await dialog.getByLabel('Check line of sight').check()
  await expect(dialog.getByRole('status')).toContainText('Sight checked')
  await dialog.getByLabel('Double-space figure first hex').selectOption('3,2')
  await dialog.getByLabel('Double-space figure second hex').selectOption('4,2')
  await dialog.getByText('Direct target results').click()
  await expect(dialog.getByText(/Target 3,2 · Blocked/)).toBeVisible()
  await expect(dialog.getByText(/Target 4,2 ·/)).toHaveCount(0)
  await dialog.getByLabel('Check line of sight').uncheck()
  await expect(dialog.getByText('Range only', { exact: true })).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(dialog.getByLabel('Check line of sight')).toBeVisible()
  await dialog.getByLabel('Check line of sight').check()
  await expect(dialog.getByRole('status')).toContainText('Sight checked')
})

test('contested ground compares starts, shows routes and optional sight on desktop and phone', async ({
  page,
}) => {
  const ids = [
    ...Array.from({ length: 5 }, (_, q) => `0~${q}~2~0~g1`),
    '1~0~2~0~z1',
    '1~4~2~0~z3',
  ]
  await page.goto(mapUrl(FIXTURE_HEX_MAP, ids))
  await waitForAppReady(page)
  await page.keyboard.press('Alt+a')
  const dialog = page.getByRole('dialog')
  await dialog
    .getByRole('button', { name: 'Contested ground', exact: true })
    .click()
  await dialog.getByRole('spinbutton', { name: 'Move', exact: true }).fill('2')
  await expect(dialog.getByText('Arrival calculations complete.')).toBeVisible()
  await dialog
    .getByLabel('Inspect a space')
    .selectOption({ label: '(2,2) level 1' })
  await expect(
    dialog.getByText(/Tie · Player 1, Player 3/).first(),
  ).toBeVisible()
  await expect(
    dialog.getByText(/Player 1: turn 1 · Player 3: turn 1/).first(),
  ).toBeVisible()
  await expect(dialog.locator('svg polyline')).toHaveCount(4)
  await dialog.getByLabel('Show sight from the inspected space').check()
  await expect(dialog.getByText(/Sight checked for 4 spaces/)).toBeVisible()
  await dialog.getByText('Results by space').click()
  await expect(
    dialog.getByRole('button', { name: /\(0,2\).*sight visible/ }),
  ).toBeVisible()
  await dialog
    .getByRole('checkbox', { name: 'Player 3', exact: true })
    .uncheck()
  await expect(
    dialog.getByText(
      'Choose another player to compare. One player’s reach is shown.',
    ),
  ).toBeVisible()
  await expect(dialog.getByText('Arrival calculations complete.')).toBeVisible()
  await expect(dialog.getByText(/Player 1 first/).first()).toBeVisible()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(
    dialog.getByRole('combobox', { name: 'Report section' }),
  ).toHaveValue('Contested ground')
  await expect(dialog.getByLabel('Inspect a space')).toHaveValue('2,2@1')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Alt+a')
  await expect(dialog.getByLabel('Inspect a space')).toHaveValue('2,2@1')
  await expect(
    dialog.getByLabel('Show sight from the inspected space'),
  ).toBeChecked()
})

test('contested ground reports blocked sight without changing arrival ownership', async ({
  page,
}) => {
  const ids = [
    ...Array.from({ length: 5 }, (_, q) => `0~${q}~2~0~g1`),
    ...Array.from({ length: 5 }, (_, i) => `${i + 1}~2~2~0~r1`),
    '1~0~2~0~z1',
    '1~4~2~0~z3',
  ]
  await page.goto(mapUrl(FIXTURE_HEX_MAP, ids))
  await waitForAppReady(page)
  await page.keyboard.press('Alt+a')
  const dialog = page.getByRole('dialog')
  await dialog
    .getByRole('button', { name: 'Contested ground', exact: true })
    .click()
  await expect(dialog.getByText('Arrival calculations complete.')).toBeVisible()
  await dialog
    .getByLabel('Inspect a space')
    .selectOption({ label: '(0,2) level 1' })
  await expect(dialog.getByText(/Player 1 first/).first()).toBeVisible()
  await dialog.getByLabel('Show sight from the inspected space').check()
  await expect(dialog.getByText(/Sight checked for/)).toBeVisible()
  await dialog.getByText('Results by space').click()
  await expect(
    dialog.getByRole('button', { name: /\(4,2\).*sight blocked by/ }),
  ).toBeVisible()
  await expect(dialog.getByText(/Player 1 first/).first()).toBeVisible()
})
