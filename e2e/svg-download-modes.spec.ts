import { readFile } from 'node:fs/promises'
import { openSvgDownloads } from './drawer'
import { expect, FIXTURE_URL, test, waitForAppReady } from './fixtures'
import { openLegacySvgPreview, setEditorView } from './settings'

test('current-level SVG downloads are unchanged in both editor views', async ({
  page,
}) => {
  await page.goto(FIXTURE_URL)
  await waitForAppReady(page)
  await page.evaluate(() => {
    const uid = window.__TEST__?.listPieces()[0]?.uid
    if (uid) window.__TEST__?.setSelectedPieceIDs([uid])
  })

  await setEditorView(page, '3d')
  await openLegacySvgPreview(page)
  const legacySvg = await page.evaluate(async () => {
    const svg = document.getElementById('2d-svg-view')
    if (!(svg instanceof SVGSVGElement)) {
      throw new Error('Legacy SVG preview was not mounted')
    }
    const importModule = (path: string) => import(path)
    const [
      { serializeSvgWithEmbeddedFont },
      { default: store },
      { getOverlayPageLayers },
      { getOverlayLevel },
    ] = await Promise.all([
      importModule('/src/svg-map/exportSvg.ts'),
      importModule('/src/store/store.ts'),
      importModule('/src/pdf-svg-shared/overlayStack.ts'),
      importModule('/src/utils/map-utils.ts'),
    ])
    const state = store.getState()
    const overlayLevel = getOverlayLevel(state.boardPieces, state.boardHexes)
    const overlayPages = getOverlayPageLayers(
      state.boardPieces,
      state.hexMap.objectiveMarkers ?? [],
    )
    const overlayPageIndex = state.viewingLevel - overlayLevel
    const isOverlayLevel =
      state.is2DOverlayLevelEnabled &&
      Number.isInteger(overlayPageIndex) &&
      overlayPageIndex >= 0 &&
      overlayPageIndex < overlayPages.length
    const isLegendLevel =
      state.isShowPdfPieceLegend &&
      state.viewingLevel === overlayLevel + overlayPages.length
    return serializeSvgWithEmbeddedFont(
      svg,
      state.isShow2DExportLevelLogo && !isLegendLevel && !isOverlayLevel
        ? state.viewingLevel
        : undefined,
      { levelLogoAsLiveText: state.isShow2DExportLevelLogoLiveText },
    )
  })

  const downloadCurrentLevelSvg = async () => {
    await openSvgDownloads(page)
    const downloadPromise = page.waitForEvent('download')
    await page
      .getByRole('button', { name: 'Download this level (SVG)' })
      .click()
    const download = await downloadPromise
    const path = await download.path()
    if (!path) throw new Error('SVG download did not produce a file')
    return readFile(path, 'utf8')
  }

  await setEditorView(page, '2d')
  await setEditorView(page, '3d')
  await expect(page.locator('[id="2d-svg-view"]')).toHaveCount(0)
  const freeSvg = await downloadCurrentLevelSvg()

  const beforeBirdsEye = await page.evaluate(() => window.__TEST__?.snapshot())
  await setEditorView(page, '2d')
  await expect(page.locator('[id="2d-svg-view"]')).toHaveCount(0)
  const birdsEyeSvg = await downloadCurrentLevelSvg()
  const afterBirdsEye = await page.evaluate(() => window.__TEST__?.snapshot())

  expect(freeSvg).toBe(legacySvg)
  expect(birdsEyeSvg).toBe(freeSvg)
  expect(afterBirdsEye).toMatchObject({
    mapId: beforeBirdsEye?.mapId,
    pieceCount: beforeBirdsEye?.pieceCount,
    selectedPieceIDs: beforeBirdsEye?.selectedPieceIDs,
    activePieceID: beforeBirdsEye?.activePieceID,
    viewingLevel: beforeBirdsEye?.viewingLevel,
    undoCount: beforeBirdsEye?.undoCount,
  })
})
