import { Document, PDFDownloadLink } from '@react-pdf/renderer'
import { useMemo } from 'react'
import type { PropsWithChildren } from 'react'
import { useSnackbar } from 'notistack'
import { getObjectiveMarkerExportWarning } from '../data/objectiveMarkerExportWarning'
import useBoundStore from '../store/store'
import { withoutUndrawnExportPieces } from '../pdf-svg-shared/undrawnExportPieces'
import { getExportViewport } from '../pdf-svg-shared/exportViewport'
import { makeBuriedMarksByUID } from '../utils/tileMarks'
import { getMapFilename } from '../utils/mapFilename'
import { PdfMapLevels6PerPage } from './PdfMap6LevelsPerPage'
import { registerPdfFonts } from './registerPdfFonts'

registerPdfFonts()

export const ReactPdfDownloadLink = (props: PropsWithChildren) => {
  const storeBoardHexes = useBoundStore((s) => s.boardHexes)
  const storeBoardPieces = useBoundStore((s) => s.boardPieces)
  const { boardHexes, boardPieces } = useMemo(
    () => withoutUndrawnExportPieces(storeBoardHexes, storeBoardPieces),
    [storeBoardHexes, storeBoardPieces],
  )
  const hexMap = useBoundStore((s) => s.hexMap)
  const exportPaddingHexes = useBoundStore((s) => s.exportPaddingHexes)
  const viewport = useMemo(
    () =>
      getExportViewport(
        boardPieces,
        hexMap.objectiveMarkers ?? [],
        exportPaddingHexes,
      ),
    [boardPieces, hexMap.objectiveMarkers, exportPaddingHexes],
  )
  const { enqueueSnackbar } = useSnackbar()
  const warnAboutMarkerOverlaps = () => {
    const warning = getObjectiveMarkerExportWarning(
      hexMap.objectiveMarkers ?? [],
      storeBoardPieces,
      'PDF',
    )
    if (warning) enqueueSnackbar(warning, { variant: 'warning' })
  }
  const isPdfColorBorders = useBoundStore((s) => s.isPdfColorBorders)
  const isShowPdfOverlayLayer = useBoundStore((s) => s.isShowPdfOverlayLayer)
  const isShowPdfOverlayOnPlacedLevel = useBoundStore(
    (s) => s.isShowPdfOverlayOnPlacedLevel,
  )
  const isShowPdfGridLinesOverSublevels = useBoundStore(
    (s) => s.isShowPdfGridLinesOverSublevels,
  )
  const isShowPdfLevelLogo = useBoundStore((s) => s.isShowPdfLevelLogo)
  const isShowPdfTileLetters = useBoundStore((s) => s.isShowPdfTileLetters)
  const isShowPdfBuriedMarks = useBoundStore((s) => s.isShowPdfBuriedMarks)
  const genericTerrainColorsKey = useBoundStore(
    (s) =>
      `${s.genericSolidCapColor}|${s.genericSolidSideColor}|${s.genericFluidCapColor}|${s.genericFluidSideColor}|${s.isShowPdfPieceLegend}|${s.isShowPdfLadderOverlay}`,
  )
  const useLegacyStartZones = useBoundStore((s) => s.useLegacyStartZones)
  const is2DOverlayLevelEnabled = useBoundStore(
    (s) => s.is2DOverlayLevelEnabled,
  )
  const buriedMarksByUID = useMemo(
    () => makeBuriedMarksByUID(boardHexes, boardPieces),
    [boardHexes, boardPieces],
  )
  if ('error' in viewport) return <p role="alert">{viewport.error}</p>
  return (
    <PDFDownloadLink
      document={
        <Document
          key={`${genericTerrainColorsKey}|${exportPaddingHexes}`}
          title={hexMap.name}
        >
          <PdfMapLevels6PerPage
            boardHexes={boardHexes}
            boardPieces={boardPieces}
            isPdfColorBorders={isPdfColorBorders}
            isShowPdfOverlayLayer={isShowPdfOverlayLayer}
            isShowPdfOverlayOnPlacedLevel={isShowPdfOverlayOnPlacedLevel}
            isShowPdfGridLinesOverSublevels={isShowPdfGridLinesOverSublevels}
            isShowPdfLevelLogo={isShowPdfLevelLogo}
            isShowPdfTileLetters={isShowPdfTileLetters}
            isShowPdfBuriedMarks={isShowPdfBuriedMarks}
            buriedMarksByUID={buriedMarksByUID}
            useLegacyStartZones={useLegacyStartZones}
            is2DOverlayLevelEnabled={is2DOverlayLevelEnabled}
            objectiveMarkers={hexMap.objectiveMarkers ?? []}
          />
        </Document>
      }
      fileName={`${getMapFilename(hexMap.name, hexMap.author)}.pdf`}
      onClick={warnAboutMarkerOverlaps}
    >
      {props.children}
    </PDFDownloadLink>
  )
}
