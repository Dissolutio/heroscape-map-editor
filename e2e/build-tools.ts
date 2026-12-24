import type { Page } from '@playwright/test'
import { PHONE_DOCK_QUERY } from '../src/controls/buildDock/layout'
import {
  buildPickerGroups,
  penModeLabel,
} from '../src/data/buildPickerFamilies'
import { piecesSoFar } from '../src/data/pieces'
import { openDrawer } from './drawer'

export function buildDock(page: Page) {
  return page.getByRole('region', { name: 'Build dock', exact: true })
}

export async function openBuildPicker(page: Page) {
  const dock = buildDock(page)
  const handle = dock.getByRole('button', { name: 'Build picker' })
  if ((await handle.getAttribute('aria-expanded')) !== 'true')
    await handle.click()
  await dock.getByRole('region', { name: 'Piece picker' }).waitFor()
  return dock
}

/** On desktop the open picker covers part of the map; close it to click there. */
export async function closeBuildPicker(page: Page) {
  const handle = buildDock(page).getByRole('button', { name: 'Build picker' })
  if ((await handle.getAttribute('aria-expanded')) === 'true')
    await handle.click()
  await buildDock(page)
    .getByRole('region', { name: 'Piece picker' })
    .waitFor({ state: 'hidden' })
}

function isPhoneDock(page: Page) {
  return page.evaluate((query) => matchMedia(query).matches, PHONE_DOCK_QUERY)
}

export async function pickPieceByName(page: Page, name: string) {
  const isCompact = await isPhoneDock(page)
  if (isCompact) {
    const category = buildPickerGroups.find((group) => group.heading === name)
    const id =
      category?.ids[0] ??
      Object.values(piecesSoFar).find((piece) => piece.title === name)?.id ??
      buildPickerGroups
        .flatMap((group) => group.ids)
        .find((mode) => penModeLabel(mode) === name)
    if (!id) throw new Error(`Piece or terrain type ${name} is not in the dock`)
    const stock = await stockPiece(page, id)
    if (name === 'Objective Marker') await stock.click()
    else await stock.dblclick()
    return buildDock(page)
  }
  const stock = buildDock(page)
    .locator('.stock-row')
    .getByRole('button', { name, exact: true })
  if (
    (await stock.count()) === 1 &&
    (await stock.isEnabled()) &&
    (await stock.getAttribute('data-stock'))
  ) {
    const paint = buildDock(page).getByRole('button', {
      name: 'Paint',
      exact: true,
    })
    if (
      (await stock.getAttribute('aria-pressed')) !== 'true' ||
      (await paint.getAttribute('aria-pressed')) !== 'true'
    )
      await stock.dblclick()
    return buildDock(page)
  }
  const dock = await openBuildPicker(page)
  const picker = dock.getByRole('region', { name: 'Piece picker' })
  await picker.getByRole('textbox', { name: 'Search pieces' }).fill(name)
  await picker.getByRole('button', { name, exact: true }).click()
  if (name !== 'Objective Marker')
    await dock.getByRole('button', { name: /^Active Piece / }).dblclick()
  return dock
}

export async function stockPiece(page: Page, id: string) {
  const dock = buildDock(page)
  const group = buildPickerGroups.find((candidate) =>
    candidate.ids.includes(id),
  )
  if (!group) throw new Error(`Piece ${id} is not in the build picker`)
  await dock.waitFor()
  if (!(await isPhoneDock(page))) return desktopStockPiece(page, group, id)
  const stock = dock.locator(`.stock-row [data-stock="${id}"]`)
  const category = group.heading
    ? dock.getByRole('button', { name: group.heading, exact: true })
    : dock.locator('.stock-row .stock-category')
  if (await stock.isVisible()) return stock

  const back = dock.locator('.stock-row > button.stock.family')
  let currentFamily =
    (await back.count()) > 0
      ? ((await back.getAttribute('data-family')) ?? '')
      : ''
  if (currentFamily) {
    const familyBack = back.filter({ hasText: `‹ ${currentFamily}` })
    if (!(await familyBack.isVisible())) {
      await back.dispatchEvent('click')
      await familyBack.waitFor({ state: 'visible' })
    }
    if (currentFamily !== group.family) {
      await familyBack.dispatchEvent('click')
      currentFamily = ''
      await dock
        .locator('.stock-family')
        .getByRole('button', { name: group.family, exact: true })
        .waitFor({ state: 'visible' })
    }
  }
  if (!currentFamily) {
    await dock
      .locator('.stock-family')
      .getByRole('button', { name: group.family, exact: true })
      .dispatchEvent('click')
    if (group.heading && group.ids.length > 1) {
      await category.or(stock).waitFor({ state: 'visible' })
    } else await stock.waitFor({ state: 'visible' })
  }

  if (group.heading) {
    if (group.ids.length === 1) await stock.waitFor({ state: 'visible' })
    else if (await category.isVisible()) {
      await category.dispatchEvent('click')
      await stock.waitFor({ state: 'visible' })
    }
  } else await stock.waitFor({ state: 'visible' })
  if (!(await stock.isVisible()))
    throw new Error(`Piece ${id} is not visible in the build dock`)
  return stock
}

/** Desktop: the family's button, then a mark group. Nothing scrolls sideways. */
async function desktopStockPiece(
  page: Page,
  group: (typeof buildPickerGroups)[number],
  id: string,
) {
  const dock = buildDock(page)
  const stock = dock.locator(`.dock-panel [data-stock="${id}"]`)
  if (await stock.isVisible()) return stock
  const family = dock.locator(`.dock-family[data-family="${group.family}"]`)
  if ((await family.getAttribute('aria-pressed')) !== 'true')
    await family.dispatchEvent('click')
  if (group.family === 'Map marks' && group.heading)
    await dock
      .getByRole('group', { name: 'Map mark groups' })
      .getByRole('button', { name: group.heading, exact: true })
      .dispatchEvent('click')
  await stock.waitFor({ state: 'visible' })
  return stock
}

export async function openResizeShift(page: Page) {
  const panel = page.getByRole('region', {
    name: 'Resize / Shift',
    exact: true,
  })
  const drawer = await openDrawer(page)
  if (!(await panel.isVisible()))
    await drawer
      .getByRole('button', { name: 'Resize / Shift', exact: true })
      .click()
  await panel.waitFor()
  return panel
}
