import { Pieces } from '../src/types'
import {
  buildDock,
  closeBuildPicker,
  openBuildPicker,
  pickPieceByName,
} from './build-tools'
import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  clickHex,
  expect,
  FIXTURE_URL,
  mapUrl,
  test,
  setPen,
  waitForAppReady,
  waitForStillMap,
} from './fixtures'

const samples = [
  ['Land', 'Sand', Pieces.sand1],
  ['Trees and plants', 'Evergreen Tree (10)', Pieces.tree10],
  ['Rocks', 'Rock Outcrop (1)', Pieces.outcrop1],
  ['Laur Wall', 'Laur Pillar', Pieces.laurWallSquarePillar],
  ['Ruins', 'Ruins (2)', Pieces.ruins2],
  ['Fortress', 'Fortress Wall Base (End)', Pieces.castleBaseEnd],
  ['Ship and gear', 'Cannon', Pieces.cannon],
  ['Map marks', 'Start Zone: Player 1', Pieces.startZone1],
] as const

const supportedMap = mapUrl(
  FIXTURE_HEX_MAP,
  Array.from({ length: 36 }, (_, index) => index)
    .filter((index) => index !== 15)
    .map((index) => {
      const r = Math.floor(index / 6)
      return `0~${(index % 6) - Math.floor(r / 2)}~${r}~0~${Pieces.grass1}`
    }),
)

test('a first visit keeps Grass 1 active after loading the default map', async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: 'http://localhost:5173',
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
  })
  const page = await context.newPage()
  try {
    await page.goto('/hs?e2e=1')
    await waitForAppReady(page)
    const dock = buildDock(page)
    await expect(
      dock.getByRole('button', { name: 'Build picker' }),
    ).toContainText('Grass')
    await expect(
      dock.getByRole('button', { name: 'Active Piece 1-hex Grass' }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(
      await page.evaluate(() => window.__TEST__?.snapshot().pieceCount),
    ).toBeGreaterThan(0)
  } finally {
    await context.close()
  }
})

test('Leaving paint remembers the size and double-clicking another size paints it', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const dock = buildDock(page)
  await setPen(page, 'g', 3)
  await setPen(page, 'select', 0)
  await expect(dock.locator('[data-stock=g3]')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await dock.locator('[data-stock=g1]').dblclick()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().penPieceID))
    .toBe('g1')

  await setPen(page, 'select', 0)
  await setPen(page, 'gn', 1)
  await setPen(page, 'select', 0)
  await expect(dock.locator('[data-stock=gn2]')).toBeVisible()
  await dock.locator('[data-stock=gn2]').dblclick()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().penPieceID))
    .toBe('gn2')
})

for (const phone of [false, true]) {
  test.describe(phone ? '360px touch dock' : 'desktop dock', () => {
    test.use({
      viewport: phone
        ? { width: 360, height: 640 }
        : { width: 1440, height: 900 },
      hasTouch: phone,
    })
    for (const [family, name, id] of samples) {
      test(`finds and places a piece from ${family}`, async ({ page }) => {
        await page.goto(supportedMap)
        await waitForAppReady(page)
        const dock = await openBuildPicker(page)
        const picker = dock.getByRole('region', { name: 'Piece picker' })
        await picker.getByRole('button', { name: family, exact: true }).click()
        const tile = picker.getByRole('button', { name, exact: true })
        if (phone) await tile.tap()
        else await tile.click()
        await expect(
          dock.getByRole('button', { name: 'Build picker' }),
        ).toContainText(name)
        if (phone) {
          await expect(picker).toBeHidden()
          expect(
            await dock.evaluate((element) => element.scrollWidth),
          ).toBeLessThanOrEqual(360)
        } else {
          await expect(picker).toBeVisible()
        }
        const active = dock.getByRole('button', { name: /^Active Piece / })
        await expect(active).toContainText(name)
        await active.dblclick()
        await waitForStillMap(page)
        const target = { q: 2, r: 2, altitude: 0 }
        if (phone) {
          const point = await page.evaluate(
            (hex) => window.__TEST__?.screenPosOfHex(hex),
            target,
          )
          const canvas = page.locator('canvas[data-engine]')
          if (!point) throw new Error('Placement hex is off screen')
          await canvas.tap({ position: point })
        } else {
          await clickHex(page, target)
        }
        await expect
          .poll(() =>
            page.evaluate(
              (pieceID) =>
                window.__TEST__
                  ?.listPieces()
                  .filter((piece) => piece.inventoryID === pieceID).length,
              id,
            ),
          )
          .toBe(1)
      })
    }
  })
}

test('places a Fortress Banner on an existing battlement', async ({ page }) => {
  await page.goto(supportedMap)
  await waitForAppReady(page)

  await pickPieceByName(page, 'Battlement')
  await closeBuildPicker(page)
  const supportHex = { q: 1, r: 2, altitude: 1 }
  await clickHex(page, supportHex)
  await expect
    .poll(() =>
      page.evaluate(
        (pieceID) =>
          window.__TEST__
            ?.listPieces()
            .filter((piece) => piece.inventoryID === pieceID).length,
        Pieces.battlement,
      ),
    )
    .toBe(1)

  await pickPieceByName(page, 'Fortress Banner')
  await closeBuildPicker(page)
  await clickHex(page, supportHex)
  await expect
    .poll(() =>
      page.evaluate(
        (pieceID) =>
          window.__TEST__
            ?.listPieces()
            .filter((piece) => piece.inventoryID === pieceID).length,
        Pieces.fortressBanner,
      ),
    )
    .toBe(1)
})

test.describe('phone compact rotation', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })

  test('keeps the rotation footprint visible through repeated taps', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    const dock = await pickPieceByName(page, 'Cannon')
    const grid = dock.getByTestId('rotation-grid')
    const rotate = dock.getByRole('button', { name: 'Rotate piece' })
    const footprint = grid.locator('svg > g[opacity="1"] path')

    await expect(footprint).toHaveCount(1)
    let transform = await footprint.getAttribute('transform')
    for (let turn = 0; turn < 5; turn += 1) {
      await rotate.tap()
      await expect
        .poll(() => footprint.getAttribute('transform'))
        .not.toBe(transform)
      transform = await footprint.getAttribute('transform')
    }

    const backgroundColor = await rotate.evaluate(
      (button) => getComputedStyle(button).backgroundColor,
    )
    expect(backgroundColor).toMatch(/rgba\([^)]*,\s*0(?:\.\d+)?\)$/)
  })
})

test('camera turn moves rotation sectors with the footprint', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const dock = await pickPieceByName(page, 'Cannon')
  const grid = dock.getByTestId('rotation-grid')
  const transform = await grid.getAttribute('style')
  await page.keyboard.press('Control+ArrowRight')
  await expect.poll(() => grid.getAttribute('style')).not.toBe(transform)
  const sector = dock.getByRole('button', {
    name: '2-times rotated 60 degrees',
    exact: true,
  })
  const point = await sector.evaluate((button) => {
    const grid = button.parentElement
    if (!grid) throw new Error('Rotation grid is missing')
    const bounds = grid.getBoundingClientRect()
    const matrix = new DOMMatrix(getComputedStyle(grid).transform)
    const angle =
      (Number(button.getAttribute('data-sector-angle')) * Math.PI) / 180
    const radius = grid.clientWidth / 3
    const offset = matrix.transformPoint({
      x: radius * Math.cos(angle),
      y: radius * Math.sin(angle),
    })
    return {
      x: bounds.x + bounds.width / 2 + offset.x,
      y: bounds.y + bounds.height / 2 + offset.y,
    }
  })
  await page.mouse.click(point.x, point.y)
  await expect(sector).toHaveAttribute('aria-pressed', 'true')
})

test('desktop level bars and typed level set the map level', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  const dock = buildDock(page)
  const level = dock.getByRole('spinbutton', { name: 'Viewing level' })
  await dock.getByRole('button', { name: 'View level 1', exact: true }).click()
  await expect(level).toHaveValue('1')
  await level.fill('2')
  await level.press('Enter')
  await expect(level).toHaveValue('2')
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot().viewingLevel))
    .toBe(2)
})
