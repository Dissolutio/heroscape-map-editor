import type { Page } from '@playwright/test'
import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  expect,
  findPieceUid,
  mapUrl,
  setPen,
  test,
  waitForAppReady,
} from './fixtures'
import { openSettingsTab } from './settings'

const BIG_MAP = {
  ...FIXTURE_HEX_MAP,
  id: 'e2e-drag-ghost',
  name: 'E2E Drag Ghost',
  shape: 'rectangle',
  width: 18,
  length: 18,
}
const URL = mapUrl(BIG_MAP, ['0~2~2~0~g24', '0~13~3~0~tr15'])

const drag = (page: Page) =>
  page.evaluate(() => window.__TEST__?.snapshot().drag)
const pagePoint = async (
  page: Page,
  hex: { q: number; r: number; altitude: number },
) => {
  const point = await page.evaluate(
    (target) => window.__TEST__?.screenPosOfHex(target) ?? null,
    hex,
  )
  const bounds = await page.locator('canvas').first().boundingBox()
  if (!point || !bounds) throw new Error('Hex is not on screen')
  return { x: bounds.x + point.x, y: bounds.y + point.y }
}
/** The piece's hex that is farthest from its origin, and lies on screen. */
const farHexOf = async (page: Page, uid: string) => {
  const hexes = await page.evaluate(
    (id) => window.__TEST__?.listPieceHexes(id) ?? [],
    uid,
  )
  const piece = await page.evaluate(
    (id) => window.__TEST__?.listPieces().find((item) => item.uid === id),
    uid,
  )
  if (!piece || !hexes.length) throw new Error('Piece has no hexes')
  const distance = (hex: { q: number; r: number }) => {
    const q = hex.q - piece.pieceCoords.q
    const r = hex.r - piece.pieceCoords.r
    return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
  }
  return hexes.reduce((far, hex) => (distance(hex) > distance(far) ? hex : far))
}
const select = async (page: Page, uid: string) => {
  await setPen(page, 'select', 0)
  const point = await pagePoint(page, await farHexOf(page, uid))
  await page.mouse.click(point.x, point.y)
  await expect
    .poll(() =>
      page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
    )
    .toEqual([uid])
  await waitForAppReady(page)
}

for (const look of ['Free camera', "Bird's eye"]) {
  test(`${look}: the ghost stays with its footprint while a far hex is held`, async ({
    page,
  }) => {
    await page.goto(URL)
    await waitForAppReady(page)
    if (look !== 'Free camera') {
      const settings = await openSettingsTab(page, '3D View')
      await settings.getByRole('combobox', { name: 'Camera mode' }).click()
      await page.getByRole('option', { name: look }).click()
      await settings.getByRole('button', { name: 'Close settings' }).click()
      await waitForAppReady(page)
    }
    const uid = await findPieceUid(page, { inventoryID: 'g24' })
    await select(page, uid)
    const held = await farHexOf(page, uid)
    const from = await pagePoint(page, held)
    const to = await pagePoint(page, {
      q: held.q + 1,
      r: held.r + 3,
      altitude: 0,
    })
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    for (let step = 1; step <= 8; step += 1) {
      await page.mouse.move(
        from.x + ((to.x - from.x) * step) / 8,
        from.y + ((to.y - from.y) * step) / 8,
      )
    }
    const follows = async () => {
      const state = await drag(page)
      return {
        start: state?.startHex && [state.startHex.q, state.startHex.r],
        end: state?.grabbedHex && [state.grabbedHex.q, state.grabbedHex.r],
        ghosts: state?.ghostOffsets.length,
        together: state?.ghostOffsets.every((offset) => offset <= 1.001),
      }
    }
    const expected = {
      start: [held.q, held.r],
      end: [held.q + 1, held.r + 3],
      ghosts: 1,
      together: true,
    }
    await expect.poll(follows).toEqual(expected)

    // Turning the piece keeps the start, the held hex and the ghost together.
    for (let turn = 0; turn < 2; turn += 1) {
      await page.mouse.wheel(0, 100)
      await page.waitForTimeout(250)
      await expect.poll(follows).toEqual(expected)
    }
    await page.keyboard.press('Escape')
    await page.mouse.up()
  })
}
