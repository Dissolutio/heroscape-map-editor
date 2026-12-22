import { expect, FIXTURE_URL, test, waitForAppReady } from './fixtures'

test('every registered piece has drag and operation ghosts', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)

  const expected = await page.evaluate(
    () => window.__TEST__?.showPieceGhostCatalog() ?? [],
  )
  expect(expected.length).toBeGreaterThan(0)
  expected.sort()

  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const ghosts =
            window.__TEST__
              ?.listMountedPieceGhosts()
              .filter((ghost) => ghost.meshCount > 0) ?? []
          return Object.fromEntries(
            (['drag', 'operation'] as const).map((kind) => [
              kind,
              ghosts
                .filter((ghost) => ghost.kind === kind)
                .map((ghost) => ghost.inventoryID)
                .sort(),
            ]),
          )
        }),
      { timeout: 120_000 },
    )
    .toEqual({ drag: expected, operation: expected })
})
