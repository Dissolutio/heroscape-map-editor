import { Pieces } from '../src/types'
import { stockPiece } from './build-tools'
import { FIXTURE_HEX_MAP } from './fixture-map'
import {
  test,
  mapUrl,
  expect,
  waitForAppReady,
  waitForStillMap,
  FIXTURE_URL,
  saveEvidence,
} from './fixtures'
import { openSettingsTab } from './settings'

function overlaps(
  first: { x: number; y: number; width: number; height: number },
  second: { x: number; y: number; width: number; height: number },
) {
  return (
    first.x < second.x + second.width &&
    first.x + first.width > second.x &&
    first.y < second.y + second.height &&
    first.y + first.height > second.y
  )
}

async function setTheme(
  page: import('@playwright/test').Page,
  theme: 'Light' | 'Dark',
) {
  const settings = await openSettingsTab(page, 'General')
  await settings.getByRole('combobox', { name: 'Theme' }).click()
  await page.getByRole('option', { name: theme, exact: true }).click()
  await expect(page.locator('html')).toHaveAttribute(
    'data-theme',
    theme.toLowerCase(),
  )
  await settings.getByRole('button', { name: 'Close settings' }).click()
}

for (const touch of [false, true]) {
  test.describe(touch ? 'phone pull' : 'mouse pull', () => {
    test.use({
      hasTouch: touch,
      viewport: touch
        ? { width: 390, height: 844 }
        : { width: 1280, height: 800 },
    })
    test('limited stock, direct move, return to dock and undo', async ({
      page,
    }) => {
      test.setTimeout(120000)
      const id = Pieces.swamp1
      await page.goto(
        mapUrl({ ...FIXTURE_HEX_MAP, setsUsed: ['J'] }, [
          `0~0~2~0~${id}`,
          `0~2~2~0~${id}`,
        ]),
      )
      await waitForAppReady(page)
      await waitForStillMap(page)
      const stock = await stockPiece(page, id)
      await expect(stock).toBeDisabled()
      await expect(stock.locator('b')).toHaveText('0')
      await expect(page.locator('[data-stock=g1]')).toHaveCount(0)
      const box = await page.locator('canvas[data-engine]').boundingBox()
      const dock = await page.locator('[data-return-zone]').boundingBox()
      const uid = await page.evaluate(
        () =>
          window.__TEST__?.listPieces().find((p) => p.pieceCoords.q === 0)?.uid,
      )
      if (!box || !dock || !uid) throw Error('No draggable tile')
      const cdp = await page.context().newCDPSession(page)
      const drag = async (end: { x: number; y: number }) => {
        const p = await page.evaluate(
          (uid) => window.__TEST__?.screenPosOfPiece(uid),
          uid,
        )
        if (!p) throw Error('Missing tile')
        const start = { x: box.x + p.x, y: box.y + p.y }
        if (touch) {
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchStart',
            touchPoints: [start],
          })
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchMove',
            touchPoints: [end],
          })
          await cdp.send('Input.dispatchTouchEvent', {
            type: 'touchEnd',
            touchPoints: [],
          })
        } else {
          await page.mouse.move(start.x, start.y)
          await page.mouse.down()
          await page.mouse.move(end.x, end.y, { steps: 4 })
          await page.mouse.up()
        }
      }
      const point = await page.evaluate(() =>
        window.__TEST__?.screenPosOfHex({ q: 2, r: 1, altitude: 0 }),
      )
      if (!point) throw Error('No target')
      await drag({ x: box.x + point.x, y: box.y + point.y + (touch ? 64 : 0) })
      await expect
        .poll(() =>
          page.evaluate(
            (uid) =>
              window.__TEST__?.listPieces().find((p) => p.uid === uid)
                ?.pieceCoords.q,
            uid,
          ),
        )
        .toBe(2)
      await waitForStillMap(page)
      await drag({ x: dock.x + 40, y: dock.y + 40 })
      await expect(stock).toBeEnabled()
      await expect(stock.locator('b')).toHaveText('1')
      await page.keyboard.press('Control+z')
      await expect(stock).toBeDisabled()
      await expect
        .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
        .toBe(2)
    })
    test('pull, turn and paint', async ({ page }) => {
      test.setTimeout(120000)
      await page.goto(FIXTURE_URL)
      await waitForAppReady(page)
      await waitForStillMap(page)
      await expect(page.getByText('Pull a piece onto the map')).toBeVisible()
      const tile = await stockPiece(page, 'g2')
      await expect(tile).toBeVisible()
      if (!touch) {
        await setTheme(page, 'Light')
        await saveEvidence(page, 'dock-1280x800', {
          animations: 'disabled',
        })
        await setTheme(page, 'Dark')
        await saveEvidence(page, 'dock-1280x800-dark', {
          animations: 'disabled',
        })
      } else {
        await saveEvidence(page, 'dock-phone', {
          animations: 'disabled',
        })
      }
      const idleActiveColor = await page
        .locator('.active-stock')
        .evaluate((element) => getComputedStyle(element).backgroundColor)
      const bounds = await tile.boundingBox()
      const box = await page.locator('canvas[data-engine]').boundingBox()
      const point = await page.evaluate(() =>
        window.__TEST__?.screenPosOfHex({ q: 1, r: 1, altitude: 0 }),
      )
      if (!bounds || !box || !point) throw Error('Missing drag endpoint')
      const start = { x: bounds.x + bounds.width / 2, y: bounds.y + 30 }
      const end = { x: box.x + point.x, y: box.y + point.y + (touch ? 64 : 0) }
      const cdp = await page.context().newCDPSession(page)
      // Send timed taps so software rendering between calls doesn't
      // stretch a double tap into two separate gestures.
      let timestamp = Date.now() / 1000
      const nextTime = () => {
        timestamp += 0.05
        return timestamp
      }
      const finger = (
        type: 'touchStart' | 'touchMove' | 'touchEnd',
        ...touchPoints: { x: number; y: number }[]
      ) =>
        cdp.send('Input.dispatchTouchEvent', {
          type,
          touchPoints,
          timestamp: nextTime(),
        })
      if (touch) {
        await finger('touchStart', start)
        await finger('touchMove', { ...start, y: start.y - 32 })
        await finger('touchMove', end)
        await expect(page.getByText('Tap to turn')).toBeVisible()
        await expect(page.getByText('Drop here to put it back')).toBeVisible()
        // The Active Piece's model stands still during a drag.
        await expect(
          page.locator('.active-stock canvas.active-piece-model'),
        ).toHaveAttribute('data-spinning', 'false')
        await finger('touchStart', end, { x: 310, y: 410 })
      } else {
        await page.mouse.move(start.x, start.y)
        await page.mouse.down()
        await page.mouse.move(start.x, start.y - 30)
        await page.mouse.move(end.x, end.y, { steps: 4 })
        await page.keyboard.press('r')
      }
      expect(
        await page.evaluate(() => window.__TEST__?.snapshot().drag?.state),
      ).toBe('dragging')
      if (touch) await finger('touchEnd')
      else await page.mouse.up()
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              window.__TEST__?.listPieces().find((p) => p.inventoryID === 'g2')
                ?.rotation,
          ),
        )
        .toBe(1)
      await expect(page.getByText('Pull a piece onto the map')).toBeHidden()
      await expect(
        page.getByText('Double-tap a piece to paint with it.'),
      ).toBeVisible()
      await expect
        .poll(() =>
          page.evaluate(() => [
            localStorage.getItem('dock-placement-hint-seen'),
            localStorage.getItem('dock-paint-hint-seen'),
          ]),
        )
        .toEqual(['1', '1'])
      timestamp = Date.now() / 1000
      if (touch) {
        for (let i = 0; i < 2; i++) {
          await finger('touchStart', start)
          await finger('touchEnd')
        }
      } else await tile.dblclick()
      const paint = page.getByRole('button', { name: 'Paint', exact: true })
      await expect(paint).toHaveAttribute('aria-pressed', 'true')
      await expect
        .poll(() =>
          page
            .locator('.active-stock')
            .evaluate((element) => getComputedStyle(element).backgroundColor),
        )
        .not.toBe(idleActiveColor)
      await expect(
        page.getByText('Double-tap a piece to paint with it.'),
      ).toBeHidden()
      await page.keyboard.press('Escape')
      await expect(paint).toHaveAttribute('aria-pressed', 'false')
      await waitForStillMap(page)
      const placed = await page.evaluate(() => {
        const item = window.__TEST__
          ?.listPieces()
          .find((p) => p.inventoryID === 'g2')
        if (!item) return null
        return {
          uid: item.uid,
          point: window.__TEST__?.screenPosOfPiece(item.uid),
        }
      })
      if (!placed?.point) throw Error('Missing placed piece')
      const pos = { x: box.x + placed.point.x, y: box.y + placed.point.y }
      timestamp = Date.now() / 1000
      async function tap() {
        if (touch) {
          await finger('touchStart', pos)
          await finger('touchEnd')
        } else {
          for (const type of ['mousePressed', 'mouseReleased'] as const)
            await cdp.send('Input.dispatchMouseEvent', {
              type,
              ...pos,
              button: 'left',
              buttons: type === 'mousePressed' ? 1 : 0,
              clickCount: 1,
              timestamp: nextTime(),
            })
        }
      }
      if (!touch) await page.mouse.move(pos.x, pos.y)
      await tap()
      expect(
        await page.evaluate(() => window.__TEST__?.snapshot().selectedPieceIDs),
      ).toContain(placed.uid)
      await tap()
      await expect
        .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
        .toBe(5)
      await page.keyboard.press('Control+z')
      await expect
        .poll(() => page.evaluate(() => window.__TEST__?.listPieces().length))
        .toBe(6)
      await waitForStillMap(page)
      const one = await stockPiece(page, 'g1')
      const boundsOne = await one.boundingBox()
      if (!boundsOne) throw Error('Missing grass tile')
      timestamp = Date.now() / 1000
      if (touch) {
        for (let i = 0; i < 2; i++) {
          await finger('touchStart', {
            x: boundsOne.x + 30,
            y: boundsOne.y + 28,
          })
          await finger('touchEnd')
        }
      } else await one.dblclick()
      await expect(
        page.locator('.active-stock').getByText('1-hex Grass'),
      ).toBeVisible()
      await expect(
        page.getByRole('button', { name: 'Paint', exact: true }),
      ).toHaveAttribute('aria-pressed', 'true')
      await expect(
        page.getByText('Double-tap a piece to paint with it.'),
      ).toBeHidden()
      await expect
        .poll(() => page.locator('.active-stock').getAttribute('data-paint'))
        .toBe('true')
      const points = await page.evaluate(() =>
        [0, 1].map((q) =>
          window.__TEST__?.screenPosOfHex({ q, r: 4, altitude: 0 }),
        ),
      )
      const [a, b] = points.map((p) => {
        if (!p) throw Error('Stroke off map')
        return { x: box.x + p.x, y: box.y + p.y }
      })
      if (touch) {
        await finger('touchStart', a)
        await finger('touchMove', b)
        await finger('touchMove', a)
        await finger('touchEnd')
      } else {
        await page.mouse.move(a.x, a.y)
        await page.mouse.down()
        await page.mouse.move(b.x, b.y)
        await page.mouse.move(a.x, a.y)
        await page.mouse.up()
      }
      const count = () =>
        page.evaluate(() => window.__TEST__?.listPieces().length)
      await expect.poll(count).toBe(8)
      await page.keyboard.press('Control+z')
      await expect.poll(count).toBe(6)
    })
  })
}

test.describe('responsive dock', () => {
  test.use({
    hasTouch: true,
    viewport: { width: 360, height: 640 },
  })

  test('keeps the active piece clear of dock controls on phones', async ({
    page,
  }) => {
    await page.goto(FIXTURE_URL)
    await waitForAppReady(page)
    await waitForStillMap(page)

    for (const viewport of [
      { width: 360, height: 640, name: 'dock-360x640' },
      { width: 800, height: 360, name: 'dock-800x360' },
    ]) {
      await page.setViewportSize({
        width: viewport.width,
        height: viewport.height,
      })
      await waitForStillMap(page)
      const active = page.locator('.active-stock')
      await expect(active).toBeVisible()
      await page.emulateMedia({ reducedMotion: 'reduce' })
      await expect(active.locator('.active-piece-model')).toHaveAttribute(
        'data-spinning',
        'false',
      )
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      const activeBounds = await active.boundingBox()
      const toolbarBounds = await page
        .getByRole('toolbar', { name: 'Mobile build actions' })
        .boundingBox()
      if (!activeBounds || !toolbarBounds)
        throw new Error('Missing active piece or dock controls')
      const activeButtonBounds = await active.locator('.stock').boundingBox()
      if (!activeButtonBounds) throw new Error('Missing active piece')
      expect(activeButtonBounds.height).toBeGreaterThanOrEqual(56)
      expect(overlaps(activeBounds, toolbarBounds)).toBe(false)

      if (viewport.width === 360) {
        const levelBounds = await page
          .locator('.dock-level .viewing-level-control')
          .boundingBox()
        const cameraBounds = await page
          .locator('.camera-controls-mobile')
          .boundingBox()
        if (!levelBounds || !cameraBounds)
          throw new Error('Missing level or camera controls')
        expect(overlaps(activeBounds, levelBounds)).toBe(false)
        expect(overlaps(activeBounds, cameraBounds)).toBe(false)
      }

      await setTheme(page, 'Light')
      await saveEvidence(page, viewport.name, { animations: 'disabled' })
      await setTheme(page, 'Dark')
      await saveEvidence(page, `${viewport.name}-dark`, {
        animations: 'disabled',
      })
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
      await expect(active).toBeVisible()
    }
  })
})

test.describe('phone dock pictures', () => {
  test.use({
    hasTouch: true,
    viewport: { width: 360, height: 844 },
  })

  test('shows each picker level and painting at both phone widths', async ({
    page,
  }) => {
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(FIXTURE_URL)
      await waitForAppReady(page)
      const dock = page.getByRole('region', {
        name: 'Build dock',
        exact: true,
      })
      const returnToFamilies = async () => {
        const back = dock.locator('.stock-row > button.stock.family')
        await back.tap()
        await expect(back).toHaveText('‹ Full-height terrain')
        await back.tap()
        await expect(
          dock.getByRole('button', { name: 'Map marks', exact: true }),
        ).toBeVisible()
      }

      for (const theme of ['Light', 'Dark'] as const) {
        await setTheme(page, theme)
        const evidence = `dock-${width}-${theme.toLowerCase()}`
        await saveEvidence(page, `${evidence}-families`, {
          animations: 'disabled',
        })

        await dock
          .getByRole('button', { name: 'Full-height terrain', exact: true })
          .tap()
        await expect(
          dock.getByRole('button', { name: 'Grass', exact: true }),
        ).toBeVisible()
        await saveEvidence(page, `${evidence}-full-height`, {
          animations: 'disabled',
        })

        await dock.getByRole('button', { name: 'Grass', exact: true }).tap()
        await expect(
          dock.getByRole('button', { name: '1-hex Grass', exact: true }),
        ).toBeVisible()
        await saveEvidence(page, `${evidence}-grass`, {
          animations: 'disabled',
        })

        await returnToFamilies()
        const mapMarks = dock.getByRole('button', {
          name: 'Map marks',
          exact: true,
        })
        await mapMarks.scrollIntoViewIfNeeded()
        await mapMarks.tap()
        await expect(
          dock.getByRole('button', { name: 'Start zones', exact: true }),
        ).toBeVisible()
        await saveEvidence(page, `${evidence}-map-marks`, {
          animations: 'disabled',
        })

        await dock.locator('.stock-row > button.stock.family').tap()
        // The row slides back to the families before it can be used again.
        await expect(mapMarks).toBeVisible()
        const grass = await stockPiece(page, Pieces.grass1)
        await grass.dblclick()
        await expect(
          dock.getByRole('button', { name: 'Paint', exact: true }),
        ).toHaveAttribute('aria-pressed', 'true')
        await saveEvidence(page, `${evidence}-painting`, {
          animations: 'disabled',
        })
        await dock.getByRole('button', { name: 'Paint', exact: true }).tap()
        await returnToFamilies()
      }
    }
  })
})
