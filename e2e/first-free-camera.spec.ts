import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import {
  expect,
  mapUrl,
  test,
  waitForAppReady,
  waitForStillCamera,
} from './fixtures'
import { openSettingsTab } from './settings'

const maps = [
  {
    name: 'rectangle',
    map: FIXTURE_HEX_MAP,
    switchWith: 'header',
  },
  {
    name: 'hexagon',
    map: {
      ...FIXTURE_HEX_MAP,
      id: 'e2e-first-free-hexagon',
      shape: 'hexagon',
      width: 3,
      length: 3,
    },
    switchWith: 'settings',
  },
  {
    name: 'infinite map',
    map: {
      ...FIXTURE_HEX_MAP,
      id: 'e2e-first-free-infinite',
      shape: 'infinite',
    },
    switchWith: 'header',
  },
] as const

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
})

for (const { name, map, switchWith } of maps) {
  test(`first Free entry frames the ${name} from above`, async ({ page }) => {
    test.setTimeout(180_000)
    await page.addInitScript(() => {
      localStorage.clear()
      localStorage.setItem('cameraModePreference', JSON.stringify('birdsEye'))
    })
    await page.goto(mapUrl(map, FIXTURE_PIECE_IDS))
    await waitForAppReady(page)
    await expect(
      page.getByRole('button', { name: 'View 2D Map' }),
    ).toHaveAttribute('aria-pressed', 'true')

    if (switchWith === 'settings') {
      const settings = await openSettingsTab(page, '3D View')
      await settings.getByRole('combobox', { name: 'Camera mode' }).click()
      await page.getByRole('option', { name: 'Free' }).click()
      await settings.getByRole('button', { name: 'Close settings' }).click()
    } else {
      await page.getByRole('button', { name: 'View 3D Map' }).click()
    }

    await waitForAppReady(page)
    await expect(
      page.getByRole('button', { name: 'Unlock camera' }),
    ).toBeVisible()

    await expect
      .poll(
        async () => {
          const pose = await page.evaluate(
            () => window.__TEST__?.cameraPose() ?? null,
          )
          if (!pose) return 0
          const [x, y, z] = pose.position
          const [targetX, targetY, targetZ] = pose.target
          return (
            (Math.atan2(y - targetY, Math.hypot(x - targetX, z - targetZ)) *
              180) /
            Math.PI
          )
        },
        { timeout: 30_000 },
      )
      .toBeGreaterThanOrEqual(25)

    await waitForStillCamera(page)
    const points = await page.evaluate(async () => {
      const importModule = (path: string) => import(path)
      const { default: store } = await importModule('/src/store/store.ts')
      return store.getState().boardPieces.map((piece: { uid: string }) => ({
        uid: piece.uid,
        point: window.__TEST__?.screenPosOfPiece(piece.uid) ?? null,
      }))
    })
    const canvasBounds = await page.locator('canvas[data-engine]').boundingBox()
    const dockBounds = await page
      .getByRole('region', { name: 'Build dock', exact: true })
      .boundingBox()
    expect(canvasBounds).not.toBeNull()
    expect(dockBounds).not.toBeNull()
    expect(points.length).toBeGreaterThan(0)
    for (const { uid, point } of points) {
      expect(point, `${uid} should be projected on screen`).not.toBeNull()
      expect(point?.x).toBeGreaterThanOrEqual(0)
      expect(point?.x).toBeLessThanOrEqual(canvasBounds?.width ?? 0)
      expect(point?.y).toBeGreaterThanOrEqual(0)
      expect(point?.y).toBeLessThanOrEqual(canvasBounds?.height ?? 0)
      expect((point?.y ?? Infinity) + (canvasBounds?.y ?? 0)).toBeLessThan(
        dockBounds?.y ?? 0,
      )
    }
  })
}

test('phone view-switch fills stay inside the pill in both themes', async ({
  page,
}) => {
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  const group = page.getByRole('group', { name: 'Map view' })
  for (const width of [360, 390]) {
    await page.setViewportSize({ width, height: 844 })
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme })
      await expect(page.locator('html')).toHaveAttribute(
        'data-theme',
        colorScheme,
      )
      const groupBounds = await group.boundingBox()
      const active = group.getByRole('button', { pressed: true })
      const activeBounds = await active.boundingBox()
      const fill = await active.evaluate((button) => {
        const style = getComputedStyle(button, '::before')
        const bounds = button.getBoundingClientRect()
        const top = Number.parseFloat(style.top)
        const bottom = Number.parseFloat(style.bottom)
        return {
          y: bounds.y + top,
          height: bounds.height - top - bottom,
        }
      })
      expect(groupBounds).not.toBeNull()
      expect(activeBounds?.height).toBeGreaterThanOrEqual(44)
      expect(fill.y).toBeGreaterThanOrEqual(groupBounds?.y ?? Infinity)
      expect(fill.y + fill.height).toBeLessThanOrEqual(
        (groupBounds?.y ?? 0) + (groupBounds?.height ?? 0),
      )
      expect(
        Math.abs(
          fill.y +
            fill.height / 2 -
            ((groupBounds?.y ?? 0) + (groupBounds?.height ?? 0) / 2),
        ),
      ).toBeLessThanOrEqual(1)
    }
  }
})
