import { openDrawer } from './drawer'
import { readFileSync } from 'node:fs'
import { expect, mapUrl, test, waitForAppReady } from './fixtures'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'

const jsonFixture = new URL(
  '../src/__tests__/fixtures/convert-map-shape-hexagon.json',
  import.meta.url,
)
const virtualscapeFixture = new URL(
  '../src/__tests__/fixtures/vs-void-mat-single.hsc',
  import.meta.url,
)
const virtualscapePdfFixture = new URL(
  '../src/__tests__/fixtures/vs-pdf/08-glyphs-and-start-zones.vs-1.0.7.pdf',
  import.meta.url,
)

async function dispatchFileDrop(
  page: import('@playwright/test').Page,
  name: string,
  bytes: Buffer,
  type = '',
) {
  return page.evaluate(
    ({ name, bytes, type }) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(new File([new Uint8Array(bytes)], name, { type }))
      const dragOver = new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
      })
      document.body.dispatchEvent(dragOver)
      const drop = new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
      })
      document.body.dispatchEvent(drop)
      return {
        dragOverPrevented: dragOver.defaultPrevented,
        dropPrevented: drop.defaultPrevented,
      }
    },
    { name, bytes: Array.from(bytes), type },
  )
}

test('loads dropped JSON and VirtualScape maps without opening the file', {
  tag: '@smoke',
}, async ({ page }) => {
  await page.goto(mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)

  const jsonDrop = await dispatchFileDrop(
    page,
    'convert-map-shape-hexagon.json',
    readFileSync(jsonFixture),
    'application/json',
  )
  expect(jsonDrop).toEqual({
    dragOverPrevented: true,
    dropPrevented: true,
  })
  await expect
    .poll(() =>
      page.evaluate(() => {
        const snapshot = window.__TEST__?.snapshot()
        return { mapId: snapshot?.mapId, pieceCount: snapshot?.pieceCount }
      }),
    )
    .toEqual({ mapId: 'convert-map-shape-hexagon', pieceCount: 2 })
  await waitForAppReady(page)
  expect(new URL(page.url()).pathname).toBe('/hs')

  const virtualscapeDrop = await dispatchFileDrop(
    page,
    'vs-void-mat-single.hsc',
    readFileSync(virtualscapeFixture),
  )
  expect(virtualscapeDrop).toEqual({
    dragOverPrevented: true,
    dropPrevented: true,
  })
  await expect
    .poll(() =>
      page.evaluate(() => {
        const snapshot = window.__TEST__?.snapshot()
        return { mapId: snapshot?.mapId, pieceCount: snapshot?.pieceCount }
      }),
    )
    .toMatchObject({ pieceCount: 2 })
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__TEST__
          ?.listPieces()
          .map(({ inventoryID }) => inventoryID)
          .sort(),
      ),
    )
    .toEqual(['g1', 'vc1'])
  await waitForAppReady(page)
  expect(new URL(page.url()).pathname).toBe('/hs')
})

test('loads a dropped VirtualScape PDF', async ({ page }) => {
  const pdfImportRequests: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('/pdf-import/loadVirtualscapePdf'))
      pdfImportRequests.push(request.url())
  })
  await page.addInitScript(() => {
    Reflect.deleteProperty(Math, 'sumPrecise')
    Reflect.deleteProperty(Map.prototype, 'getOrInsertComputed')
  })
  await page.goto(mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)
  expect(pdfImportRequests).toHaveLength(0)

  const dropResult = await dispatchFileDrop(
    page,
    '08-glyphs-and-start-zones.vs-1.0.7.pdf',
    readFileSync(virtualscapePdfFixture),
    'application/pdf',
  )
  expect(dropResult).toEqual({
    dragOverPrevented: true,
    dropPrevented: true,
  })
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot()?.pieceCount))
    .toBe(15)
  expect(pdfImportRequests.length).toBeGreaterThan(0)
  expect(
    await page.evaluate(
      () =>
        typeof Reflect.get(Math, 'sumPrecise') === 'function' &&
        typeof Reflect.get(Map.prototype, 'getOrInsertComputed') === 'function',
    ),
  ).toBe(true)
  await waitForAppReady(page)
})

test('warns for unsupported drops and leaves the current map unchanged', async ({
  page,
}) => {
  await page.goto(mapUrl(FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS))
  await waitForAppReady(page)
  const before = await page.evaluate(() => window.__TEST__?.snapshot())

  const dropResult = await dispatchFileDrop(
    page,
    'notes.txt',
    Buffer.from('not a map'),
    'text/plain',
  )
  expect(dropResult).toEqual({
    dragOverPrevented: true,
    dropPrevented: true,
  })
  await expect(
    page.getByText('Drop one map file: .json, .gz, .hsc or .pdf'),
  ).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot()))
    .toEqual(before)
  expect(new URL(page.url()).pathname).toBe('/hs')
  await expect(
    page.getByText('Drop one map file: .json, .gz, .hsc or .pdf'),
  ).toBeHidden()
})

test('keeps the feedback dialog drop handler in control', async ({ page }) => {
  await page.goto('/hs?e2e=1')
  await waitForAppReady(page)
  const before = await page.evaluate(() => window.__TEST__?.snapshot())
  await openDrawer(page)
  await page.getByRole('button', { name: 'Feedback' }).click()

  const file = readFileSync(jsonFixture)
  await page
    .locator('[aria-label="File attachments"]')
    .evaluate((element, bytes) => {
      const dataTransfer = new DataTransfer()
      dataTransfer.items.add(
        new File([new Uint8Array(bytes)], 'map.json', {
          type: 'application/json',
        }),
      )
      const drop = new DragEvent('drop', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
      })
      element.dispatchEvent(drop)
      if (!drop.defaultPrevented)
        throw new Error('Feedback drop was not handled')
    }, Array.from(file))

  await expect(
    page.getByRole('button', { name: 'Remove map.json' }),
  ).toBeVisible()
  await expect(
    page.getByText('Drop one map file: .json, .gz, .hsc or .pdf'),
  ).toHaveCount(0)
  await expect
    .poll(() => page.evaluate(() => window.__TEST__?.snapshot()))
    .toEqual(before)
})
