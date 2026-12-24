import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import { expect, mapUrl, test, waitForAppReady } from './fixtures'

const unknownPieceId = '0~0~0~0~future-terrain'
const unknownMapUrl = mapUrl(FIXTURE_HEX_MAP, [
  ...FIXTURE_PIECE_IDS,
  unknownPieceId,
])
const unknownMapFile = {
  name: 'unknown-piece-map.json',
  mimeType: 'application/json',
  buffer: Buffer.from(
    JSON.stringify({
      hexMap: FIXTURE_HEX_MAP,
      boardPieces: [...FIXTURE_PIECE_IDS, unknownPieceId],
    }),
  ),
}
const secondUnknownMapFile = {
  ...unknownMapFile,
  buffer: Buffer.from(
    JSON.stringify({
      hexMap: FIXTURE_HEX_MAP,
      boardPieces: [...FIXTURE_PIECE_IDS, '0~0~0~0~future-water'],
    }),
  ),
}

test('unknown-piece load summaries persist until dismissed', async ({
  page,
}) => {
  await page.locator('#jsonupload').setInputFiles(unknownMapFile)

  const summary = page.getByRole('alert').filter({ hasText: 'unknown piece' })
  await expect(summary).toContainText(
    'Skipped 1 unknown piece (future-terrain)',
  )
  await expect(
    summary.getByRole('button', { name: 'Dismiss', exact: true }),
  ).toBeVisible()
  await expect
    .poll(() =>
      summary.evaluate((notice) => {
        const container = notice.closest('.notistack-SnackbarContainer')
        const wrapper = container?.firstElementChild
        const dismissButton = notice.querySelector('button')
        return [
          container && getComputedStyle(container).pointerEvents,
          wrapper && getComputedStyle(wrapper).pointerEvents,
          getComputedStyle(notice).pointerEvents,
          dismissButton ? getComputedStyle(dismissButton).pointerEvents : null,
        ]
      }),
    )
    .toEqual(['none', 'none', 'none', 'auto'])
  await expect(page.locator('.snackbar-lane')).toHaveCSS('position', 'fixed')
  const [headerBounds, workspaceBounds] = await Promise.all([
    page.locator('header').boundingBox(),
    page.locator('.editor-workspace').boundingBox(),
  ])
  if (!headerBounds || !workspaceBounds) {
    throw new Error('Missing header or editor workspace')
  }
  expect(workspaceBounds.y).toBe(headerBounds.y + headerBounds.height)

  const loadedNotice = page.getByRole('alert').filter({
    hasText: 'Loaded map:',
  })
  await expect(loadedNotice).toBeHidden()
  await expect(summary).toBeVisible()

  await summary.getByRole('button', { name: 'Dismiss', exact: true }).click()
  await expect(summary).toHaveCount(0)
})

test('a later load replaces an earlier summary of the same kind', async ({
  page,
}) => {
  await page.locator('#jsonupload').setInputFiles(unknownMapFile)
  const summary = page.getByRole('alert').filter({ hasText: 'unknown piece' })
  await expect(summary).toContainText('Skipped 1 unknown piece')

  await page.locator('#jsonupload').setInputFiles(secondUnknownMapFile)
  await expect(summary).toHaveCount(1)
  await expect(summary).toContainText('Skipped 1 unknown piece (future-water)')
})

test.describe('on a phone', () => {
  // Sideways, a phone is short and touch-first.
  test.use({ hasTouch: true })

  test('phone snackbars stay clear of the quick actions and build sheet', async ({
    page,
  }) => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 844, height: 390 },
    ]) {
      await page.setViewportSize(viewport)
      await page.goto(unknownMapUrl)
      await waitForAppReady(page)

      const summary = page
        .getByRole('alert')
        .filter({ hasText: 'unknown piece' })
      await expect(summary).toBeVisible()
      const actions = page.getByRole('toolbar', {
        name: 'Mobile build actions',
      })
      await expect(actions).toBeVisible()
      const dock = page.getByRole('region', { name: 'Build dock' })
      if (viewport.width < 600) {
        // A phone's build sheet is the dock itself, with a family open.
        const family = dock.getByRole('button', {
          name: 'Full-height terrain',
          exact: true,
        })
        await family.click()
        await expect(
          dock.getByRole('button', { name: 'Grass', exact: true }),
        ).toBeVisible()
      }

      const [snackbarBounds, actionsBounds, dockBounds] = await Promise.all([
        summary.boundingBox(),
        actions.boundingBox(),
        dock.boundingBox(),
      ])
      if (!snackbarBounds || !actionsBounds || !dockBounds) {
        throw new Error('Missing snackbar or mobile build controls')
      }
      const overlaps = (
        first: NonNullable<typeof snackbarBounds>,
        second: NonNullable<typeof actionsBounds>,
      ) =>
        first.x < second.x + second.width &&
        first.x + first.width > second.x &&
        first.y < second.y + second.height &&
        first.y + first.height > second.y

      expect(overlaps(snackbarBounds, actionsBounds)).toBe(false)
      expect(overlaps(snackbarBounds, dockBounds)).toBe(false)
      await summary
        .getByRole('button', { name: 'Dismiss', exact: true })
        .click()
    }
  })
})
