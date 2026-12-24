import { openSettingsTab, setEditorView } from './settings'
import { openSvgDownloads } from './drawer'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { Pieces } from '../src/types'
import { FIXTURE_HEX_MAP, FIXTURE_PIECE_IDS } from './fixture-map'
import { expect, mapUrl, saveEvidence, test, waitForAppReady } from './fixtures'

const pieceKeyURL = mapUrl({ ...FIXTURE_HEX_MAP, width: 12, length: 12 }, [
  ...FIXTURE_PIECE_IDS,
  `0~5~5~0~${Pieces.grass24}`,
  `0~6~1~0~${Pieces.grass2}`,
  `0~6~5~0~${Pieces.grass3}`,
  `0~3~8~0~${Pieces.grass7}`,
  `0~8~6~0~${Pieces.rock1}`,
  `0~9~9~0~${Pieces.sand1}`,
  `0~5~1~0~${Pieces.sand2}`,
  `0~8~2~0~${Pieces.sand3}`,
  `0~4~9~0~${Pieces.rock2}`,
  `0~7~10~0~${Pieces.rock3}`,
  `0~1~0~0~${Pieces.water3}`,
  `0~10~2~0~${Pieces.tree10}`,
  `0~3~2~0~${Pieces.laurWallLong}`,
  `0~8~4~0~${Pieces.laurWallSquarePillar}`,
  `0~9~6~0~${Pieces.laurWallShort}`,
  `0~10~8~0~${Pieces.ladder}`,
  `0~6~9~0~${Pieces.ropeLadder}`,
  `0~10~10~0~${Pieces.glyphPower}`,
])

test('whole-map ZIP and combined SVG each trigger one download', async ({
  page,
}) => {
  await page.goto(pieceKeyURL)
  await waitForAppReady(page)
  await openSettingsTab(page, 'PDF Export')
  await page
    .getByRole('button', { name: 'View pdf build instructions' })
    .click()
  await page
    .getByRole('checkbox', { name: 'Include piece key in SVG and PDF' })
    .check()
  await setEditorView(page, '2d')
  await page.waitForFunction(
    () => typeof window.__TEST__?.snapshot().viewingLevel === 'number',
  )
  const viewingLevelBeforeExport = await page.evaluate(
    () => window.__TEST__?.snapshot().viewingLevel,
  )
  await openSvgDownloads(page)

  const downloads: string[] = []
  page.on('download', (download) =>
    downloads.push(download.suggestedFilename()),
  )

  const zipPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download whole map (.zip)' }).click()
  const zipDownload = await zipPromise
  const zipPath = await zipDownload.path()
  if (!zipPath) throw new Error('ZIP download did not produce a file')
  const archive = unzipSync(new Uint8Array(await readFile(zipPath)))
  const zipFiles = Object.keys(archive)
  expect(zipFiles.some((path) => path.endsWith('/legend.svg'))).toBe(true)
  expect(zipFiles.some((path) => path.endsWith('/99-overlay.svg'))).toBe(true)
  expect(zipFiles.some((path) => /\/01-level-1\.svg$/.test(path))).toBe(true)
  expect(zipFiles.some((path) => /\/02-level-2\.svg$/.test(path))).toBe(true)
  await page.waitForTimeout(100)
  expect(downloads).toHaveLength(1)

  await openSvgDownloads(page)
  const svgPromise = page.waitForEvent('download')
  await page
    .getByRole('button', { name: 'Download whole map (one SVG)' })
    .click()
  const svgDownload = await svgPromise
  const svgPath = await svgDownload.path()
  if (!svgPath) throw new Error('Combined SVG download did not produce a file')
  const combinedSvg = await readFile(svgPath, 'utf8')
  const groupIDs = await page.evaluate((source) => {
    const document = new DOMParser().parseFromString(source, 'image/svg+xml')
    return [...document.querySelectorAll(':scope > g[id]')].map((group) =>
      group.getAttribute('id'),
    )
  }, combinedSvg)
  expect(groupIDs).toEqual(['level-1', 'level-2', 'overlay', 'legend'])
  const combinedSafety = await page.evaluate((source) => {
    const document = new DOMParser().parseFromString(source, 'image/svg+xml')
    return {
      textCount: document.querySelectorAll('text').length,
      strokeCount: document.querySelectorAll('[stroke], [stroke-width]').length,
    }
  }, combinedSvg)
  expect(combinedSafety).toEqual({ textCount: 0, strokeCount: 0 })
  await page.waitForTimeout(100)
  expect(downloads).toHaveLength(2)
  expect(
    await page.evaluate(() => window.__TEST__?.snapshot().viewingLevel),
  ).toBe(viewingLevelBeforeExport)
  await page.setContent(combinedSvg)
  await expect(page.locator('svg > g#level-1')).toBeVisible()
  await saveEvidence(page, 'svg-combined-export')
})

test('PDF downloads include the piece key with both border modes', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 700, height: 900 })
  await page.goto(pieceKeyURL)
  await waitForAppReady(page)
  await openSettingsTab(page, 'PDF Export')
  await page
    .getByRole('button', { name: 'View pdf build instructions' })
    .click()
  await page
    .getByRole('checkbox', { name: 'Include piece key in SVG and PDF' })
    .check()
  const colorBorders = page.getByRole('checkbox', {
    name: 'PDF Color Borders',
  })

  const downloadPdf = async (name: string) => {
    const link = page.getByRole('button', {
      name: /Download build instructions \.pdf/,
    })
    await expect(link).toBeVisible()
    const downloadPromise = page.waitForEvent('download')
    await link.click()
    const download = await downloadPromise
    const path = await download.path()
    if (!path) throw new Error('PDF download did not produce a file')
    const pdf = await readFile(path)
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF')
    await download.saveAs(testInfo.outputPath(name))
  }

  await colorBorders.check()
  await downloadPdf('piece-key-color-borders.pdf')
  await colorBorders.uncheck()
  await downloadPdf('piece-key-dark-borders.pdf')
})
