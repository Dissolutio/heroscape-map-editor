import { withoutUndrawnExportPieces } from '../pdf-svg-shared/undrawnExportPieces'
import { useMemo } from 'react'
import { piecesSoFar } from '../data/pieces'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import {
  getObjectiveMarkerLegendLayout,
  getSvgObjectiveMarkerFooterHeight,
  getSvgObjectiveMarkerKeyFontSize,
  getSvgVisibleObjectiveMarkers,
} from '../pdf-svg-shared/objectiveMarkerExport'
import { getBoardPieceOriginHexes } from '../pdf-svg-shared/boardPieceOriginHexes'
import { getOverlayPageLayers } from '../pdf-svg-shared/overlayStack'
import {
  getExportBoardHexes,
  getExportViewport,
} from '../pdf-svg-shared/exportViewport'
import { isVoidMatPieceID } from '../data/voidMat'
import {
  type PieceKeyModel,
  getPieceKeyModel,
} from '../pdf-svg-shared/pieceKey'
import useBoundStore from '../store/store'
import { boardPieceToDecodedPieceID, getOverlayLevel } from '../utils/map-utils'
import {
  BURIED_MARKS_KEY,
  getBuriedMarksForHex,
  makeBuriedMarksByUID,
} from '../utils/tileMarks'
import {
  SvgMapShapeSettingsContext,
  type SvgMapShapeSettings,
} from './SvgMapShapes'
import { SvgMapBoardPiece } from './SvgMapBoardPiece'
import { SvgMapHex } from './SvgMapHex'
import { SvgVoidMatSymbol } from './SvgVoidAndPylons'
import {
  SvgObjectiveMarkerLegend,
  SvgObjectiveMarkerOverlay,
} from './SvgObjectiveMarkerOverlay'
import {
  SvgPieceKey,
  getSvgPieceKeyHeight,
  getSvgPieceKeyWidth,
} from './SvgPieceKey'

const NO_OBJECTIVE_MARKERS: ObjectiveMarker[] = []

const SvgMapDisplay = ({
  legendOnly = false,
  viewingLevelOverride,
  overlayEnabledOverride,
}: {
  legendOnly?: boolean
  viewingLevelOverride?: number
  overlayEnabledOverride?: boolean
}) => {
  const storeBoardHexes = useBoundStore((state) => state.boardHexes)
  const storeBoardPieces = useBoundStore((s) => s.boardPieces)
  const { boardHexes: filteredBoardHexes, boardPieces } = useMemo(
    () => withoutUndrawnExportPieces(storeBoardHexes, storeBoardPieces),
    [storeBoardHexes, storeBoardPieces],
  )
  const isShow2DExportTileLetters = useBoundStore(
    (s) => s.isShow2DExportTileLetters,
  )
  const isShow2DExportBuriedMarks = useBoundStore(
    (s) => s.isShow2DExportBuriedMarks,
  )
  const hexMap = useBoundStore((state) => state.hexMap)
  const objectiveMarkers = hexMap.objectiveMarkers ?? NO_OBJECTIVE_MARKERS
  const exportPaddingHexes = useBoundStore((s) => s.exportPaddingHexes)
  const viewport = useMemo(
    () => getExportViewport(boardPieces, objectiveMarkers, exportPaddingHexes),
    [boardPieces, objectiveMarkers, exportPaddingHexes],
  )
  const boardHexes = useMemo(
    () =>
      'error' in viewport
        ? filteredBoardHexes
        : getExportBoardHexes(filteredBoardHexes, viewport),
    [filteredBoardHexes, viewport],
  )
  const buriedMarksByUID = useMemo(
    () => makeBuriedMarksByUID(boardHexes, boardPieces),
    [boardHexes, boardPieces],
  )
  const overlayLevel = useMemo(
    () => getOverlayLevel(boardPieces, boardHexes),
    [boardPieces, boardHexes],
  )
  const overlayPages = useMemo(
    () => getOverlayPageLayers(boardPieces, objectiveMarkers),
    [boardPieces, objectiveMarkers],
  )
  const storeViewingLevel = useBoundStore((s) => s.viewingLevel)
  const viewingLevel = viewingLevelOverride ?? storeViewingLevel
  const storeOverlayEnabled = useBoundStore((s) => s.is2DOverlayLevelEnabled)
  const is2DOverlayLevelEnabled = overlayEnabledOverride ?? storeOverlayEnabled
  const overlayPageIndex =
    is2DOverlayLevelEnabled &&
    Number.isInteger(viewingLevel - overlayLevel) &&
    viewingLevel >= overlayLevel &&
    viewingLevel < overlayLevel + overlayPages.length
      ? viewingLevel - overlayLevel
      : undefined
  const isOverlayViewing = overlayPageIndex !== undefined
  const overlaySubLevelUIDs =
    overlayPageIndex === undefined
      ? undefined
      : overlayPages[overlayPageIndex]?.subLevelUIDs
  const overlayStackedUIDs =
    overlayPageIndex === undefined
      ? undefined
      : overlayPages[overlayPageIndex]?.stackedUIDs
  const isShowPieceKey = useBoundStore((s) => s.isShowPdfPieceLegend)
  const useTerrainBorderColor = true
  const genericSolidCapColor = useBoundStore((s) => s.genericSolidCapColor)
  const genericFluidCapColor = useBoundStore((s) => s.genericFluidCapColor)
  const useLegacyStartZones = useBoundStore((s) => s.useLegacyStartZones)
  const shapeSettings = useMemo<SvgMapShapeSettings>(
    () => ({
      genericSolidCapColor,
      genericFluidCapColor,
      useLegacyStartZones,
    }),
    [genericSolidCapColor, genericFluidCapColor, useLegacyStartZones],
  )
  const decodedBoardPiecesArr = useMemo(
    () =>
      boardPieces
        .map((bp) => boardPieceToDecodedPieceID(bp))
        .filter((p) => Boolean(p)),
    [boardPieces],
  )
  const pieceOriginHexes = useMemo(
    () => getBoardPieceOriginHexes(decodedBoardPiecesArr, boardHexes),
    [decodedBoardPiecesArr, boardHexes],
  )
  const pieceOriginBySourceID = useMemo(
    () =>
      new Map(
        pieceOriginHexes
          .filter((origin) => origin.sourceHexID)
          .map((origin) => [origin.sourceHexID, origin.hex]),
      ),
    [pieceOriginHexes],
  )
  const mapDimensions =
    'error' in viewport
      ? { width: 1, length: 1 }
      : { width: viewport.width, length: viewport.height }
  const boardHexesArr = useMemo(
    () => Object.values(boardHexes).sort((a, b) => a.altitude - b.altitude),
    [boardHexes],
  )
  const visibleVoidMatPieces = decodedBoardPiecesArr.filter(
    (piece) =>
      isVoidMatPieceID(piece.inventoryID) && piece.altitude <= viewingLevel,
  )
  const emptyTableHexesArr = boardHexesArr.filter(
    (hex) => (pieceOriginBySourceID.get(hex.id) ?? hex).terrain === 'empty',
  )
  const nonEmptyBoardHexesArr = boardHexesArr.filter(
    (hex) => (pieceOriginBySourceID.get(hex.id) ?? hex).terrain !== 'empty',
  )
  const visibleVoidMatSymbols = visibleVoidMatPieces.map((piece) => (
    <SvgVoidMatSymbol
      key={`void-mat-${piece.boardPieceID}`}
      piece={piece}
      isSubLevel={piece.altitude < viewingLevel}
    />
  ))
  const renderBoardHex = (hex: (typeof boardHexesArr)[number]) => {
    const originHex = pieceOriginBySourceID.get(hex.id) ?? hex
    return (
      <SvgMapHex
        key={hex.id}
        hex={originHex}
        buriedMarksByUID={buriedMarksByUID}
        viewingLevel={
          isShow2DExportBuriedMarks || isShow2DExportTileLetters
            ? viewingLevel
            : 0
        }
        overlayLevel={overlayLevel}
        isVisible={originHex.altitude <= viewingLevel}
        isSubLevel={originHex.altitude < viewingLevel}
        isOverlayViewing={isOverlayViewing}
        is2DOverlayLevelEnabled={is2DOverlayLevelEnabled}
        overlaySubLevelUIDs={overlaySubLevelUIDs}
        overlayStackedUIDs={overlayStackedUIDs}
        isShow2DExportTileLetters={isShow2DExportTileLetters}
        isShow2DExportBuriedMarks={isShow2DExportBuriedMarks}
      />
    )
  }
  const buriedMarkLevels = useMemo(
    () =>
      new Set(
        isShow2DExportBuriedMarks
          ? boardHexesArr
              .filter((hex) =>
                getBuriedMarksForHex(hex, hex.altitude, buriedMarksByUID),
              )
              .map((hex) => hex.altitude)
          : [],
      ),
    [isShow2DExportBuriedMarks, boardHexesArr, buriedMarksByUID],
  )
  const hasVisibleBuriedMarks =
    isShow2DExportBuriedMarks && buriedMarkLevels.has(viewingLevel)
  const visibleObjectiveMarkers = useMemo(
    () =>
      getSvgVisibleObjectiveMarkers(
        objectiveMarkers,
        viewingLevel,
        isOverlayViewing ? viewingLevel : overlayLevel,
        isOverlayViewing,
      ),
    [objectiveMarkers, viewingLevel, overlayLevel, isOverlayViewing],
  )
  const namedObjectiveMarkers = useMemo(
    () => visibleObjectiveMarkers.filter((marker) => marker.name?.trim()),
    [visibleObjectiveMarkers],
  )

  const viewBox =
    'error' in viewport ? { x: 0, y: 0, width: 1, height: 1 } : viewport
  const keyFontSize = getSvgObjectiveMarkerKeyFontSize(viewBox.width)
  const allNamedMarkers = objectiveMarkers.filter((marker) =>
    marker.name?.trim(),
  )
  const allMarkerLegendLayout = getObjectiveMarkerLegendLayout(
    allNamedMarkers,
    keyFontSize,
  )
  const markerFooterWidth = allNamedMarkers.length
    ? allMarkerLegendLayout.padding +
      allMarkerLegendLayout.swatchWidth +
      keyFontSize * 0.75 +
      Math.max(
        ...allNamedMarkers.map((marker) => [...(marker.name ?? '')].length),
      ) *
        keyFontSize *
        2
    : 0
  const footerWidth = Math.max(
    viewBox.width,
    markerFooterWidth,
    isShow2DExportBuriedMarks
      ? [...BURIED_MARKS_KEY].length * keyFontSize * 2
      : 0,
  )
  const objectiveLegendRowHeight = getObjectiveMarkerLegendLayout(
    namedObjectiveMarkers,
    keyFontSize,
  ).rowHeight
  const objectiveLegendHeight =
    namedObjectiveMarkers.length * objectiveLegendRowHeight
  const keyFooterHeight = getSvgObjectiveMarkerFooterHeight(
    namedObjectiveMarkers.length,
    hasVisibleBuriedMarks,
    keyFontSize,
    objectiveLegendRowHeight,
  )
  const isLegendOnly =
    legendOnly ||
    (isShowPieceKey && viewingLevel === overlayLevel + overlayPages.length)
  const shouldRenderPieceKey = isShowPieceKey || legendOnly
  const pieceKeyModel = useMemo<PieceKeyModel | null>(
    () =>
      isLegendOnly
        ? getPieceKeyModel(boardPieces, boardHexes, useTerrainBorderColor)
        : null,
    [isLegendOnly, boardPieces, boardHexes],
  )
  const legendWidth = pieceKeyModel
    ? getSvgPieceKeyWidth(pieceKeyModel, mapDimensions.width)
    : 0
  const legendHeight = pieceKeyModel
    ? getSvgPieceKeyHeight(pieceKeyModel, mapDimensions.width)
    : 0
  const viewboxStr = isLegendOnly
    ? `0 0 ${legendWidth} ${legendHeight}`
    : `${viewBox.x} ${viewBox.y} ${footerWidth} ${viewBox.height + keyFooterHeight}`
  const objectiveLegendY = viewBox.y + viewBox.height + keyFontSize * 1.1
  const buriedMarksY =
    objectiveLegendHeight > 0
      ? objectiveLegendY + objectiveLegendHeight + keyFontSize
      : viewBox.y + viewBox.height + keyFontSize * 1.1
  // const isPointerDown = useRef(false)

  if ('error' in viewport) return <p role="alert">{viewport.error}</p>

  return (
    <SvgMapShapeSettingsContext.Provider value={shapeSettings}>
      <svg
        id="2d-svg-view"
        role="img"
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        // ref={svgRef}
        viewBox={viewboxStr}
        style={{
          maxHeight: isLegendOnly ? 'none' : '99%',
          width: isLegendOnly
            ? `${(legendWidth / mapDimensions.width) * 100}%`
            : '100%',
          overflow: 'auto',
        }}
      >
        <title>{isLegendOnly ? '2D Map Legend' : '2D Map Display'}</title>

        {isLegendOnly ? (
          shouldRenderPieceKey && (
            <SvgPieceKey
              model={pieceKeyModel}
              renderOptions={{
                viewingLevel:
                  isShow2DExportBuriedMarks || isShow2DExportTileLetters
                    ? viewingLevel
                    : 0,
                overlayLevel,
                isOverlayViewing,
                is2DOverlayLevelEnabled,
                isShow2DExportTileLetters,
                isShow2DExportBuriedMarks,
              }}
              useTerrainBorderColor={useTerrainBorderColor}
              x={0}
              y={0}
              width={legendWidth}
            />
          )
        ) : (
          <g>
            {visibleVoidMatPieces.length > 0 ? (
              <>
                {emptyTableHexesArr.map(renderBoardHex)}
                {visibleVoidMatSymbols}
                {nonEmptyBoardHexesArr.map(renderBoardHex)}
              </>
            ) : (
              <>
                {visibleVoidMatSymbols}
                {boardHexesArr.map(renderBoardHex)}
              </>
            )}
            {pieceOriginHexes
              .filter((origin) => !origin.sourceHexID)
              .map(({ hex }) =>
                hex.altitude <= viewingLevel ? (
                  <SvgMapHex
                    key={`missing-origin-${hex.boardPieceUID}`}
                    hex={hex}
                    buriedMarksByUID={buriedMarksByUID}
                    viewingLevel={
                      isShow2DExportBuriedMarks || isShow2DExportTileLetters
                        ? viewingLevel
                        : 0
                    }
                    overlayLevel={overlayLevel}
                    isVisible
                    isSubLevel={hex.altitude < viewingLevel}
                    isOverlayViewing={isOverlayViewing}
                    is2DOverlayLevelEnabled={is2DOverlayLevelEnabled}
                    overlaySubLevelUIDs={overlaySubLevelUIDs}
                    overlayStackedUIDs={overlayStackedUIDs}
                    isShow2DExportTileLetters={isShow2DExportTileLetters}
                    isShow2DExportBuriedMarks={isShow2DExportBuriedMarks}
                  />
                ) : null,
              )}
            {decodedBoardPiecesArr
              .filter((bp) => {
                // when overlay mode is enabled, hide glyph/startzone/objective-like pieces
                if (is2DOverlayLevelEnabled) {
                  if (piecesSoFar[bp.inventoryID]?.isOverlayPiece) {
                    return isOverlayViewing
                  }
                  return bp.altitude <= viewingLevel
                }
                return bp.altitude <= viewingLevel
              })
              .sort((a, b) => a.altitude - b.altitude)
              .map((bp) => (
                <SvgMapBoardPiece
                  key={bp.boardPieceID}
                  piece={bp}
                  viewingLevel={viewingLevel}
                  overlayLevel={overlayLevel}
                  is2DOverlayLevelEnabled={is2DOverlayLevelEnabled}
                  isOverlayViewing={isOverlayViewing}
                  overlaySubLevelUIDs={overlaySubLevelUIDs}
                  overlayStackedUIDs={overlayStackedUIDs}
                />
              ))}
            <SvgObjectiveMarkerOverlay
              markers={visibleObjectiveMarkers}
              subLevelUIDs={overlaySubLevelUIDs}
              stackedUIDs={overlayStackedUIDs}
            />
            <SvgObjectiveMarkerLegend
              markers={namedObjectiveMarkers}
              subLevelUIDs={overlaySubLevelUIDs}
              x={viewBox.x + 0.1}
              y={objectiveLegendY}
              fontSize={keyFontSize}
              rowHeight={objectiveLegendRowHeight}
            />
            {hasVisibleBuriedMarks && (
              <text
                x={viewBox.x + 0.1}
                y={buriedMarksY}
                fill="#000000"
                fontSize={keyFontSize}
              >
                {BURIED_MARKS_KEY}
              </text>
            )}
          </g>
        )}
      </svg>
    </SvgMapShapeSettingsContext.Provider>
  )
}
export default SvgMapDisplay
