import { withoutUndrawnExportPieces } from '../pdf-svg-shared/undrawnExportPieces'
import { useMediaQuery } from '../hooks/useMediaQuery'
import {
  Document,
  Image,
  PDFDownloadLink,
  PDFViewer,
  Page,
  Text,
  View,
} from '@react-pdf/renderer'
import { useEffect, useMemo, type PropsWithChildren } from 'react'
import { piecesSoFar } from '../data/pieces'
import { getExportViewport } from '../pdf-svg-shared/exportViewport'
import {
  countPiecesUsedOnMap,
  getCombinedInventory,
  reconcileLaurLegacyToStackableUsage,
} from '../inventory/laurInventoryReconcile'
import { useSnackbar } from 'notistack'
import useBoundStore from '../store/store'
import { getObjectiveMarkerExportWarning } from '../data/objectiveMarkerExportWarning'
import {
  type BoardHexes,
  type BoardPiece,
  type BoardPieces,
  type HexMap,
  HexTerrain,
} from '../types'
import { PDF_RENDER_FORMATS } from '../utils/constants'
import { getRequiredTerrainText } from '../utils/map-utils'
import { makeBuriedMarksByUID, type BuriedMarksByUID } from '../utils/tileMarks'
import { PdfMapLevels6PerPage } from './PdfMap6LevelsPerPage'
import { PdfSvgHeroscapeLogo } from './PdfSvgHeroscapeLogo'
import { registerPdfFonts } from './registerPdfFonts'

registerPdfFonts()

function ReactPdfRoot() {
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
  const isShowPDFInventory = useBoundStore((s) => s.isShowPDFInventory)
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
  const pdfRenderFormat = useBoundStore((s) => s.pdfRenderFormat)
  const is2DOverlayLevelEnabled = useBoundStore(
    (s) => s.is2DOverlayLevelEnabled,
  )
  const isMobile = useMediaQuery('(max-width:800px)')
  const { enqueueSnackbar } = useSnackbar()
  const markerExportWarning = getObjectiveMarkerExportWarning(
    hexMap.objectiveMarkers ?? [],
    storeBoardPieces,
    'PDF',
  )

  useEffect(() => {
    if (!isMobile && markerExportWarning) {
      enqueueSnackbar(markerExportWarning, { variant: 'warning' })
    }
  }, [enqueueSnackbar, isMobile, markerExportWarning])

  if ('error' in viewport) return <p role="alert">{viewport.error}</p>
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        padding: 0,
        margin: 0,
      }}
    >
      {isMobile ? (
        <ReactPdfDownloadLink>
          Download build instructions .pdf for: {hexMap.name} by {hexMap.author}
        </ReactPdfDownloadLink>
      ) : (
        <PDFViewer width={'100%'} height={'100%'}>
          <PdfDocument
            key={`${genericTerrainColorsKey}|${exportPaddingHexes}`}
            hexMap={hexMap}
            boardHexes={boardHexes}
            boardPieces={boardPieces}
            isPdfColorBorders={isPdfColorBorders}
            isShowPdfOverlayLayer={isShowPdfOverlayLayer}
            isShowPdfOverlayOnPlacedLevel={isShowPdfOverlayOnPlacedLevel}
            isShowPdfGridLinesOverSublevels={isShowPdfGridLinesOverSublevels}
            isShowPdfLevelLogo={isShowPdfLevelLogo}
            isShowPdfTileLetters={isShowPdfTileLetters}
            isShowPdfBuriedMarks={isShowPdfBuriedMarks}
            isShowPDFInventory={isShowPDFInventory}
            useLegacyStartZones={useLegacyStartZones}
            is2DOverlayLevelEnabled={is2DOverlayLevelEnabled}
            pdfRenderFormat={pdfRenderFormat}
          />
        </PDFViewer>
      )}
    </div>
  )
}
export default ReactPdfRoot

const PdfDocument = ({
  hexMap,
  boardHexes,
  boardPieces,
  isPdfColorBorders,
  isShowPdfOverlayLayer,
  isShowPdfOverlayOnPlacedLevel,
  isShowPdfGridLinesOverSublevels,
  isShowPdfLevelLogo,
  isShowPdfTileLetters,
  isShowPdfBuriedMarks,
  isShowPDFInventory,
  useLegacyStartZones,
  is2DOverlayLevelEnabled,
  pdfRenderFormat,
}: {
  hexMap: HexMap
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  isPdfColorBorders: boolean
  isShowPdfOverlayLayer: boolean
  isShowPdfOverlayOnPlacedLevel: boolean
  isShowPdfGridLinesOverSublevels: boolean
  isShowPdfLevelLogo: boolean
  isShowPdfTileLetters: boolean
  isShowPdfBuriedMarks: boolean
  isShowPDFInventory: boolean
  useLegacyStartZones: boolean
  is2DOverlayLevelEnabled: boolean
  pdfRenderFormat: 'coversheet' | 'shortHeader' | 'condensedCoversheet'
}) => {
  const buriedMarksByUID = useMemo(
    () => makeBuriedMarksByUID(boardHexes, boardPieces),
    [boardHexes, boardPieces],
  )

  if (pdfRenderFormat === PDF_RENDER_FORMATS.COVERSHEET) {
    return (
      <PdfDocumentCoverSheet
        hexMap={hexMap}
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
        isShowPDFInventory={isShowPDFInventory}
        useLegacyStartZones={useLegacyStartZones}
        is2DOverlayLevelEnabled={is2DOverlayLevelEnabled}
      />
    )
  }

  if (pdfRenderFormat === PDF_RENDER_FORMATS.CONDENSED_COVERSHEET) {
    return (
      <PdfDocumentCondensedCoverSheet
        hexMap={hexMap}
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
        isShowPDFInventory={isShowPDFInventory}
        useLegacyStartZones={useLegacyStartZones}
        is2DOverlayLevelEnabled={is2DOverlayLevelEnabled}
      />
    )
  }

  return (
    <PdfDocumentShortHeader
      hexMap={hexMap}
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
      isShowPDFInventory={isShowPDFInventory}
      useLegacyStartZones={useLegacyStartZones}
      is2DOverlayLevelEnabled={is2DOverlayLevelEnabled}
    />
  )
}

/**
 * Coversheet format: First page features centered title, author, and map image.
 * Second page contains instructions, third page contains inventory (if enabled).
 * Layout emphasizes the map as the focal point.
 */
const PdfDocumentCoverSheet = ({
  hexMap,
  boardHexes,
  boardPieces,
  isPdfColorBorders,
  isShowPdfOverlayLayer,
  isShowPdfOverlayOnPlacedLevel,
  isShowPdfGridLinesOverSublevels,
  isShowPdfLevelLogo,
  isShowPdfTileLetters,
  isShowPdfBuriedMarks,
  buriedMarksByUID,
  isShowPDFInventory,
  useLegacyStartZones,
  is2DOverlayLevelEnabled,
}: {
  hexMap: HexMap
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  isPdfColorBorders: boolean
  isShowPdfOverlayLayer: boolean
  isShowPdfOverlayOnPlacedLevel: boolean
  isShowPdfGridLinesOverSublevels: boolean
  isShowPdfLevelLogo: boolean
  isShowPdfTileLetters: boolean
  isShowPdfBuriedMarks: boolean
  buriedMarksByUID: BuriedMarksByUID
  isShowPDFInventory: boolean
  useLegacyStartZones: boolean
  is2DOverlayLevelEnabled: boolean
}) => {
  return (
    <Document title={hexMap.name}>
      {/* Coversheet page */}
      <Page
        size="LETTER"
        style={{
          flexDirection: 'column',
          padding: 30,
          alignItems: 'center',
          justifyContent: 'space-around',
        }}
      >
        {/* Title and Author */}
        <View style={{ alignItems: 'center', marginBottom: 15 }}>
          <Text
            style={{
              fontSize: 32,
              fontWeight: 'bold',
              marginBottom: 10,
              fontFamily: 'Inter',
            }}
          >
            {hexMap.name}
          </Text>
          {hexMap.author && (
            <Text
              style={{
                fontSize: 16,
                fontFamily: 'InterItalic',
              }}
            >
              by {hexMap.author}
            </Text>
          )}
          {hexMap.mapNotes && (
            <Text
              style={{
                fontSize: 11,
                // fontFamily: 'Inter',
                marginTop: 8,
                textAlign: 'left',
              }}
            >
              {hexMap.mapNotes}
            </Text>
          )}
        </View>

        {/* Map Image - centered and takes majority of space */}
        {hexMap.mapPortraitBase64 && (
          <View
            style={{
              flexGrow: 1,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Image
              src={hexMap.mapPortraitBase64}
              style={{
                maxHeight: '400px',
                maxWidth: '100%',
                width: 'auto',
                height: 'auto',
              }}
            />
          </View>
        )}

        {/* Sets Used */}
        {hexMap.setsUsed && hexMap.setsUsed.length > 0 && (
          <View style={{ alignItems: 'center', marginTop: 20 }}>
            <Text
              style={{
                fontSize: 24,
                marginBottom: 10,
                fontFamily: 'Inter',
                textAlign: 'center',
              }}
            >
              Required Terrain
            </Text>
            <Text
              style={{
                fontSize: 11,
                textAlign: 'center',
              }}
            >
              {getRequiredTerrainText(hexMap.setsUsed)}
            </Text>
          </View>
        )}
      </Page>

      {/* Map Levels Page(s) */}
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

      {/* Inventory Page(s) */}
      <PdfPieceInventory
        isShowPDFInventory={isShowPDFInventory}
        boardPieces={boardPieces}
        setsUsed={hexMap.setsUsed ?? []}
      />
    </Document>
  )
}

/**
 * Condensed Coversheet format: First page features centered title, author, map image,
 * sets used, and condensed inventory section. Map levels on subsequent pages.
 * Layout emphasizes the map with inventory integrated into the first page.
 */
const PdfDocumentCondensedCoverSheet = ({
  hexMap,
  boardHexes,
  boardPieces,
  isPdfColorBorders,
  isShowPdfOverlayLayer,
  isShowPdfOverlayOnPlacedLevel,
  isShowPdfGridLinesOverSublevels,
  isShowPdfLevelLogo,
  isShowPdfTileLetters,
  isShowPdfBuriedMarks,
  buriedMarksByUID,
  isShowPDFInventory,
  useLegacyStartZones,
  is2DOverlayLevelEnabled,
}: {
  hexMap: HexMap
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  isPdfColorBorders: boolean
  isShowPdfOverlayLayer: boolean
  isShowPdfOverlayOnPlacedLevel: boolean
  isShowPdfGridLinesOverSublevels: boolean
  isShowPdfLevelLogo: boolean
  isShowPdfTileLetters: boolean
  isShowPdfBuriedMarks: boolean
  buriedMarksByUID: BuriedMarksByUID
  isShowPDFInventory: boolean
  useLegacyStartZones: boolean
  is2DOverlayLevelEnabled: boolean
}) => {
  return (
    <Document title={hexMap.name}>
      {/* Coversheet page with integrated inventory */}
      <Page
        size="LETTER"
        style={{
          flexDirection: 'column',
          padding: 30,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {/* Title and Author */}
        <View style={{ alignItems: 'center', marginBottom: 15 }}>
          <Text
            style={{
              fontSize: 32,
              fontWeight: 'bold',
              marginBottom: 10,
              fontFamily: 'Inter',
            }}
          >
            {hexMap.name}
          </Text>
          {hexMap.author && (
            <Text
              style={{
                fontSize: 16,
                fontFamily: 'InterItalic',
              }}
            >
              by {hexMap.author}
            </Text>
          )}
          {hexMap.mapNotes && (
            <Text
              style={{
                fontSize: 11,
                fontFamily: 'InterItalic',
                marginTop: 8,
                textAlign: 'center',
              }}
            >
              {hexMap.mapNotes}
            </Text>
          )}
        </View>

        {/* Map Image - smaller to accommodate inventory below */}
        {hexMap.mapPortraitBase64 && (
          <View
            style={{
              flexGrow: 1,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Image
              src={hexMap.mapPortraitBase64}
              style={{
                maxHeight: '300px',
                maxWidth: '100%',
                width: 'auto',
                height: 'auto',
              }}
            />
          </View>
        )}

        <View
          style={{
            flexGrow: 1,
            justifyContent: 'flex-end',
          }}
        >
          {/* Sets Used */}
          {hexMap.setsUsed && hexMap.setsUsed.length > 0 && (
            <View style={{ alignItems: 'center', marginBottom: 10 }}>
              <Text
                style={{
                  fontSize: 16,
                  marginBottom: 4,
                  fontFamily: 'Inter',
                  textAlign: 'center',
                }}
              >
                Required Terrain
              </Text>
              <Text
                style={{
                  fontSize: 9,
                  textAlign: 'center',
                  // fontFamily: 'Inter',
                }}
              >
                {getRequiredTerrainText(hexMap.setsUsed)}
              </Text>
            </View>
          )}

          {/* Condensed Inventory Section */}
          <PdfPieceInventoryCondensed
            isShowPDFInventory={isShowPDFInventory}
            boardPieces={boardPieces}
            setsUsed={hexMap.setsUsed ?? []}
          />
        </View>
      </Page>

      {/* Map Levels Page(s) */}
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
  )
}

/**
 * Short Header format: Traditional layout with header info, instructions, and inventory.
 * Similar to the legacy format but with room for future customization.
 */
const PdfDocumentShortHeader = ({
  hexMap,
  boardHexes,
  boardPieces,
  isPdfColorBorders,
  isShowPdfOverlayLayer,
  isShowPdfOverlayOnPlacedLevel,
  isShowPdfGridLinesOverSublevels,
  isShowPdfLevelLogo,
  isShowPdfTileLetters,
  isShowPdfBuriedMarks,
  buriedMarksByUID,
  useLegacyStartZones,
  is2DOverlayLevelEnabled,
  isShowPDFInventory,
}: {
  hexMap: HexMap
  boardHexes: BoardHexes
  boardPieces: BoardPieces
  isPdfColorBorders: boolean
  isShowPdfOverlayLayer: boolean
  isShowPdfOverlayOnPlacedLevel: boolean
  isShowPdfGridLinesOverSublevels: boolean
  isShowPdfLevelLogo: boolean
  isShowPdfTileLetters: boolean
  isShowPdfBuriedMarks: boolean
  buriedMarksByUID: BuriedMarksByUID
  useLegacyStartZones: boolean
  is2DOverlayLevelEnabled: boolean
  isShowPDFInventory: boolean
}) => {
  return (
    <Document title={hexMap.name}>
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
      >
        <MapPortraitHeader
          hexMap={hexMap}
          mapPortraitBase64={hexMap?.mapPortraitBase64 ?? ''}
          mapNotes={hexMap?.mapNotes ?? ''}
        />
      </PdfMapLevels6PerPage>
      <PdfPieceInventory
        isShowPDFInventory={isShowPDFInventory}
        boardPieces={boardPieces}
        setsUsed={hexMap.setsUsed ?? []}
      />
    </Document>
  )
}
const ReactPdfDownloadLink = (props: PropsWithChildren) => {
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const hexMap = useBoundStore((s) => s.hexMap)
  const isPdfColorBorders = useBoundStore((s) => s.isPdfColorBorders)
  const isShowPdfOverlayLayer = useBoundStore((s) => s.isShowPdfOverlayLayer)
  const isShowPDFInventory = useBoundStore((s) => s.isShowPDFInventory)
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
      `${s.genericSolidCapColor}|${s.genericSolidSideColor}|${s.genericFluidCapColor}|${s.genericFluidSideColor}|${s.isShowPdfLadderOverlay}`,
  )
  const useLegacyStartZones = useBoundStore((s) => s.useLegacyStartZones)
  const is2DOverlayLevelEnabled = useBoundStore(
    (s) => s.is2DOverlayLevelEnabled,
  )
  const pdfRenderFormat = useBoundStore((s) => s.pdfRenderFormat)
  const { enqueueSnackbar } = useSnackbar()
  return (
    <PDFDownloadLink
      document={
        <PdfDocument
          key={genericTerrainColorsKey}
          hexMap={hexMap}
          boardHexes={boardHexes}
          boardPieces={boardPieces}
          isPdfColorBorders={isPdfColorBorders}
          isShowPdfOverlayLayer={isShowPdfOverlayLayer}
          isShowPdfOverlayOnPlacedLevel={isShowPdfOverlayOnPlacedLevel}
          isShowPdfGridLinesOverSublevels={isShowPdfGridLinesOverSublevels}
          isShowPdfLevelLogo={isShowPdfLevelLogo}
          isShowPdfTileLetters={isShowPdfTileLetters}
          isShowPdfBuriedMarks={isShowPdfBuriedMarks}
          isShowPDFInventory={isShowPDFInventory}
          useLegacyStartZones={useLegacyStartZones}
          is2DOverlayLevelEnabled={is2DOverlayLevelEnabled}
          pdfRenderFormat={pdfRenderFormat}
        />
      }
      fileName={`${hexMap.name}.pdf`}
      onClick={() => {
        const warning = getObjectiveMarkerExportWarning(
          hexMap.objectiveMarkers ?? [],
          boardPieces,
          'PDF',
        )
        if (warning) enqueueSnackbar(warning, { variant: 'warning' })
      }}
    >
      {props.children}
    </PDFDownloadLink>
  )
}

const MapPortraitHeader = ({
  hexMap,
  mapPortraitBase64,
  mapNotes,
}: {
  hexMap: HexMap
  mapPortraitBase64: string
  mapNotes: string
}) => {
  const notesHeight = 20 * Math.ceil(mapNotes.length / 134)
  const requiredTerrainText = getRequiredTerrainText(hexMap?.setsUsed ?? [])
  return (
    <View
      style={{
        flexDirection: 'column',
        flexGrow: 0,
        padding: 0,
        alignContent: 'center',
        alignItems: 'center',
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          flexGrow: 0,
          padding: 0,
          alignContent: 'center',
          alignItems: 'center',
          flexBasis: 50,
        }}
      >
        <View
          style={{
            flexBasis: 110,
          }}
        >
          <PdfSvgHeroscapeLogo
            svgProps={{
              height: '70%',
            }}
            fillColor="black"
          />
        </View>
        <Text style={{ fontSize: '20px' }}>{hexMap.name}</Text>
        {hexMap.author && (
          <Text style={{ fontSize: '12px', paddingLeft: 5 }}>
            by: {hexMap.author}
          </Text>
        )}
      </View>
      {requiredTerrainText && (
        <View
          style={{
            flexDirection: 'row',
            flexGrow: 0,
            padding: 0,
            paddingBottom: 5,
            alignContent: 'center',
            alignItems: 'flex-start',
          }}
        >
          <Text
            style={{
              fontSize: '10px',
            }}
          >
            Required Terrain:{' '}
          </Text>
          <Text style={{ fontSize: '10px' }}>{requiredTerrainText}</Text>
        </View>
      )}

      <View
        style={{
          flexBasis: notesHeight,
        }}
      >
        <Text style={{ fontSize: '10px' }}>
          {/* STRIP OUT LINE BREAKS */}
          {/* {mapNotes.replace(/(\r\n|\n|\r)/gm, "")} */}
          {mapNotes}
        </Text>
      </View>
      <View
        style={{
          flexBasis: mapPortraitBase64 ? 200 : 0,
        }}
      >
        {mapPortraitBase64 && (
          <Image
            src={mapPortraitBase64}
            style={{
              height: '200px',
              width: 'auto',
            }}
          />
        )}
      </View>
    </View>
  )
}

const PdfPieceInventory = ({
  isShowPDFInventory,
  boardPieces,
  setsUsed,
}: {
  isShowPDFInventory: boolean
  boardPieces: BoardPiece[]
  setsUsed: string[]
}) => {
  if (!isShowPDFInventory || !boardPieces.length) {
    return null
  }

  const countsBeforeReconcile = countPiecesUsedOnMap(boardPieces, setsUsed)
  const hasConstraints = Array.isArray(setsUsed) && setsUsed.length > 0
  const combinedInventory = getCombinedInventory(setsUsed)

  const counts = hasConstraints
    ? reconcileLaurLegacyToStackableUsage({
        usedInventory: countsBeforeReconcile,
        availableInventory: combinedInventory,
      }).reconciledUsedInventory
    : countsBeforeReconcile

  const getInventoryCategoryRank = (piece: {
    terrain?: string
    isHexTerrainPiece?: boolean
    isObstaclePiece?: boolean
  }) => {
    if (
      piece.terrain === HexTerrain.glyphPower ||
      piece.terrain === HexTerrain.glyphTreasure
    ) {
      return 2
    }
    if (piece.terrain === HexTerrain.startZone) {
      return 3
    }
    if (piece.isHexTerrainPiece) {
      return 0
    }
    if (piece.isObstaclePiece) {
      return 1
    }
    return 1
  }

  const entries = Object.entries(counts)
    .map(([id, count]) => {
      const piece = piecesSoFar[id]
      return {
        id,
        count,
        title: piece?.title ?? id,
        terrain: piece?.terrain ?? '',
        size: piece?.size ?? 0,
        isHexTerrainPiece: piece?.isHexTerrainPiece ?? false,
        isObstaclePiece: piece?.isObstaclePiece ?? false,
      }
    })
    .sort((a, b) => {
      const categoryRankA = getInventoryCategoryRank(a)
      const categoryRankB = getInventoryCategoryRank(b)
      if (categoryRankA !== categoryRankB) {
        return categoryRankA - categoryRankB
      }

      const terrainOrder = a.terrain.localeCompare(b.terrain)
      if (terrainOrder !== 0) {
        return terrainOrder
      }

      if (a.isHexTerrainPiece && b.isHexTerrainPiece && a.size !== b.size) {
        return a.size - b.size
      }

      const titleOrder = a.title.localeCompare(b.title)
      if (titleOrder !== 0) {
        return titleOrder
      }

      return a.id.localeCompare(b.id)
    })

  type InventoryRow =
    | {
        kind: 'header'
        id: string
        title: string
      }
    | {
        kind: 'piece'
        id: string
        title: string
        count: number
      }

  const getSectionKey = (entry: {
    terrain?: string
    isHexTerrainPiece?: boolean
    isObstaclePiece?: boolean
  }) => {
    const categoryRank = getInventoryCategoryRank(entry)
    if (categoryRank === 0) return 'land'
    if (categoryRank === 1) return 'obstacles'
    return 'glyphsStartzones'
  }

  const sectionLabelByKey: Record<string, string> = {
    land: 'Land',
    obstacles: 'Obstacles',
    glyphsStartzones: 'Glyphs/StartZones',
  }

  const entriesWithHeaders: InventoryRow[] = []
  let currentSectionKey = ''
  for (const entry of entries) {
    const sectionKey = getSectionKey(entry)
    if (sectionKey !== currentSectionKey) {
      entriesWithHeaders.push({
        kind: 'header',
        id: `header-${sectionKey}`,
        title: sectionLabelByKey[sectionKey],
      })
      currentSectionKey = sectionKey
    }

    entriesWithHeaders.push({
      kind: 'piece',
      id: entry.id,
      title: entry.title,
      count: entry.count,
    })
  }

  const columnCount = 3
  const rowsPerColumn = Math.ceil(entriesWithHeaders.length / columnCount)
  const remaining = [...entriesWithHeaders]
  const entryColumns = Array.from(
    { length: columnCount },
    (_, colIndex): InventoryRow[] => {
      const isLastColumn = colIndex === columnCount - 1
      const column: InventoryRow[] = []
      for (let row = 0; row < rowsPerColumn; row++) {
        if (remaining.length === 0) break
        // Don't place a header as the last row of a non-last column — it would
        // be orphaned from its items which continue in the next column.
        if (
          !isLastColumn &&
          row === rowsPerColumn - 1 &&
          remaining[0].kind === 'header'
        ) {
          break
        }
        const item = remaining.shift()
        if (item) column.push(item)
      }
      return column
    },
  )
  // Flush any overflow (e.g. caused by skipped header slots) into the last column
  if (remaining.length > 0) {
    entryColumns[columnCount - 1].push(...remaining)
  }

  return (
    <Page
      size="LETTER"
      style={{
        flexDirection: 'column',
        maxHeight: '100vh',
        padding: 5,
      }}
    >
      <View
        style={{
          marginBottom: 8,
          padding: 4,
          flexDirection: 'column',
        }}
      >
        <Text style={{ fontSize: '16px', marginBottom: 2 }}>Inventory</Text>

        <View style={{ flexDirection: 'row' }}>
          {entryColumns.map((column, columnIndex) => (
            <View
              key={`inventory-column-${columnIndex + 1}`}
              style={{
                width: '33.33%',
                flexDirection: 'column',
              }}
            >
              {column.map((e) =>
                e.kind === 'header' ? (
                  <Text
                    key={e.id}
                    style={{
                      fontSize: '10px',
                      fontWeight: 'bold',
                      textDecoration: 'underline',
                      marginTop: 2,
                      marginBottom: 2,
                    }}
                  >
                    {e.title}
                  </Text>
                ) : (
                  <View
                    key={e.id}
                    style={{
                      flexDirection: 'row',
                    }}
                  >
                    <Text style={{ fontSize: '8px' }}>{e.title} </Text>
                    <Text style={{ fontSize: '8px' }}>x{e.count}</Text>
                  </View>
                ),
              )}
            </View>
          ))}
        </View>
      </View>
    </Page>
  )
}

/**
 * Condensed Inventory component for embedding in a page (not a full page itself).
 * Renders at approximately 1/3 the size of the full-page inventory.
 * Used in the Condensed Coversheet format.
 */
const PdfPieceInventoryCondensed = ({
  isShowPDFInventory,
  boardPieces,
  setsUsed,
}: {
  isShowPDFInventory: boolean
  boardPieces: BoardPiece[]
  setsUsed: string[]
}) => {
  if (!isShowPDFInventory || !boardPieces.length) {
    return null
  }

  const countsBeforeReconcile = countPiecesUsedOnMap(boardPieces, setsUsed)
  const hasConstraints = Array.isArray(setsUsed) && setsUsed.length > 0
  const combinedInventory = getCombinedInventory(setsUsed)

  const counts = hasConstraints
    ? reconcileLaurLegacyToStackableUsage({
        usedInventory: countsBeforeReconcile,
        availableInventory: combinedInventory,
      }).reconciledUsedInventory
    : countsBeforeReconcile

  const getInventoryCategoryRank = (piece: {
    terrain?: string
    isHexTerrainPiece?: boolean
    isObstaclePiece?: boolean
  }) => {
    if (
      piece.terrain === HexTerrain.glyphPower ||
      piece.terrain === HexTerrain.glyphTreasure
    ) {
      return 2
    }
    if (piece.terrain === HexTerrain.startZone) {
      return 3
    }
    if (piece.isHexTerrainPiece) {
      return 0
    }
    if (piece.isObstaclePiece) {
      return 1
    }
    return 1
  }

  const entries = Object.entries(counts)
    .map(([id, count]) => {
      const piece = piecesSoFar[id]
      return {
        id,
        count,
        title: piece?.title ?? id,
        terrain: piece?.terrain ?? '',
        size: piece?.size ?? 0,
        isHexTerrainPiece: piece?.isHexTerrainPiece ?? false,
        isObstaclePiece: piece?.isObstaclePiece ?? false,
      }
    })
    .sort((a, b) => {
      const categoryRankA = getInventoryCategoryRank(a)
      const categoryRankB = getInventoryCategoryRank(b)
      if (categoryRankA !== categoryRankB) {
        return categoryRankA - categoryRankB
      }

      const terrainOrder = a.terrain.localeCompare(b.terrain)
      if (terrainOrder !== 0) {
        return terrainOrder
      }

      if (a.isHexTerrainPiece && b.isHexTerrainPiece && a.size !== b.size) {
        return a.size - b.size
      }

      const titleOrder = a.title.localeCompare(b.title)
      if (titleOrder !== 0) {
        return titleOrder
      }

      return a.id.localeCompare(b.id)
    })

  type InventoryRow =
    | {
        kind: 'header'
        id: string
        title: string
      }
    | {
        kind: 'piece'
        id: string
        title: string
        count: number
      }

  const getSectionKey = (entry: {
    terrain?: string
    isHexTerrainPiece?: boolean
    isObstaclePiece?: boolean
  }) => {
    const categoryRank = getInventoryCategoryRank(entry)
    if (categoryRank === 0) return 'land'
    if (categoryRank === 1) return 'obstacles'
    return 'glyphsStartzones'
  }

  const sectionLabelByKey: Record<string, string> = {
    land: 'Land',
    obstacles: 'Obstacles',
    glyphsStartzones: 'Glyphs/StartZones',
  }

  // Determine layout based on number of different pieces
  const pieceCount = entries.length
  let columnCount: number
  let headerFontSize: string
  let pieceFontSize: string

  if (pieceCount < 50) {
    columnCount = 3
    headerFontSize = '8px'
    pieceFontSize = '8px'
  } else if (pieceCount > 145) {
    columnCount = 5
    headerFontSize = '6px'
    pieceFontSize = '6px'
  } else {
    columnCount = 4
    headerFontSize = '8px'
    pieceFontSize = '7px'
  }

  const entriesWithHeaders: InventoryRow[] = []
  let currentSectionKey = ''
  for (const entry of entries) {
    const sectionKey = getSectionKey(entry)
    if (sectionKey !== currentSectionKey) {
      entriesWithHeaders.push({
        kind: 'header',
        id: `header-${sectionKey}`,
        title: sectionLabelByKey[sectionKey],
      })
      currentSectionKey = sectionKey
    }

    entriesWithHeaders.push({
      kind: 'piece',
      id: entry.id,
      title: entry.title,
      count: entry.count,
    })
  }
  const rowsPerColumn = Math.ceil(entriesWithHeaders.length / columnCount)
  const remaining = [...entriesWithHeaders]
  const entryColumns = Array.from(
    { length: columnCount },
    (_, colIndex): InventoryRow[] => {
      const isLastColumn = colIndex === columnCount - 1
      const column: InventoryRow[] = []
      for (let row = 0; row < rowsPerColumn; row++) {
        if (remaining.length === 0) break
        // Don't place a header as the last row of a non-last column — it would
        // be orphaned from its items which continue in the next column.
        if (
          !isLastColumn &&
          row === rowsPerColumn - 1 &&
          remaining[0].kind === 'header'
        ) {
          break
        }
        const item = remaining.shift()
        if (item) column.push(item)
      }
      return column
    },
  )
  // Flush any overflow (e.g. caused by skipped header slots) into the last column
  if (remaining.length > 0) {
    entryColumns[columnCount - 1].push(...remaining)
  }

  return (
    <View
      style={{
        padding: 2,
        flexDirection: 'column',
        width: '100%',
        borderTop: '1px solid #ccc',
        paddingTop: 4,
      }}
    >
      <Text style={{ fontSize: '8px', marginBottom: 2, fontWeight: 'bold' }}>
        Inventory
      </Text>

      <View style={{ flexDirection: 'row' }}>
        {entryColumns.map((column, columnIndex) => (
          <View
            key={`inventory-column-condensed-${columnIndex + 1}`}
            style={{
              width: `${100 / columnCount}%`,
              flexDirection: 'column',
            }}
          >
            {column.map((e) =>
              e.kind === 'header' ? (
                <Text
                  key={e.id}
                  style={{
                    fontSize: headerFontSize,
                    fontWeight: 'bold',
                    textDecoration: 'underline',
                    marginTop: 1,
                    marginBottom: 1,
                  }}
                >
                  {e.title}
                </Text>
              ) : (
                <View
                  key={e.id}
                  style={{
                    flexDirection: 'row',
                  }}
                >
                  <Text style={{ fontSize: pieceFontSize }}>{e.title} </Text>
                  <Text style={{ fontSize: pieceFontSize }}>x{e.count}</Text>
                </View>
              ),
            )}
          </View>
        ))}
      </View>
    </View>
  )
}
