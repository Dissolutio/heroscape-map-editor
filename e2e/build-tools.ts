import type { Page } from '@playwright/test'
import { PHONE_DOCK_QUERY } from '../src/controls/buildDock/layout'
import { buildPickerGroups } from '../src/data/buildPickerFamilies'
import { piecesSoFar } from '../src/data/pieces'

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

/** Turns the dock's Paint button on for the Active Piece. */
export async function startPainting(page: Page) {
  const paint = buildDock(page).getByRole('button', {
    name: 'Paint',
    exact: true,
  })
  if ((await paint.getAttribute('aria-pressed')) !== 'true') await paint.click()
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
      Object.values(piecesSoFar).find((piece) => piece.title === name)?.id
    if (!id) throw new Error(`Piece or terrain type ${name} is not in the dock`)
    const stock = await stockPiece(page, id)
    if (name !== 'Objective Marker') {
      await stock.click()
      await startPainting(page)
    }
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
    if ((await stock.getAttribute('aria-pressed')) !== 'true')
      await stock.click()
    await startPainting(page)
    return buildDock(page)
  }
  const dock = await openBuildPicker(page)
  const picker = dock.getByRole('region', { name: 'Piece picker' })
  await picker.getByRole('textbox', { name: 'Search pieces' }).fill(name)
  await picker.getByRole('button', { name, exact: true }).click()
  if (name !== 'Objective Marker') await startPainting(page)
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
  // All pieces in rows: glyphs and markers have a button of their own.
  const marks = dock.getByRole('button', { name: 'Glyphs and markers' })
  if (await marks.isVisible()) await marks.dispatchEvent('click')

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
  // A map with terrain sets starts with all its pieces, without families.
  if ((await dock.getAttribute('data-all')) === 'true')
    await dock
      .getByRole('button', { name: 'Categories', exact: true })
      .dispatchEvent('click')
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
