import { G, Path, Polygon, Svg } from '@react-pdf/renderer'
import { useEffect, useState } from 'react'
import type { ObjectiveMarker } from '../data/objectiveMarkers'
import {
  getObjectiveMarkerExportColors,
  getObjectiveMarkerExportGeometry,
  getObjectiveMarkerLegendLayout,
} from '../pdf-svg-shared/objectiveMarkerExport'
import { type OpenTypeFont, getInterFont } from '../svg-map/exportSvg'
import { OPACITY_STACKED_OVERLAY, OPACITY_SUBLEVEL } from '../utils/constants'

const getMarkerText = (marker: ObjectiveMarker) =>
  marker.content.kind === 'number'
    ? String(marker.content.value)
    : marker.content.value

const pointsToString = (points: { x: number; y: number }[]) =>
  points.map(({ x, y }) => `${x},${y}`).join(' ')

function useInterFont(enabled: boolean) {
  const [font, setFont] = useState<OpenTypeFont | null>(null)

  useEffect(() => {
    if (!enabled) return
    let active = true
    void getInterFont().then((loadedFont) => {
      if (active) setFont(loadedFont)
    })
    return () => {
      active = false
    }
  }, [enabled])

  return font
}

export function PdfObjectiveMarkerOverlay({
  markers,
  subLevelUIDs,
  stackedUIDs,
}: {
  markers: ObjectiveMarker[]
  subLevelUIDs?: ReadonlySet<string>
  stackedUIDs?: ReadonlySet<string>
}) {
  const font = useInterFont(markers.length > 0)
  if (!markers.length) return null

  return (
    <PdfObjectiveMarkerPaths
      markers={markers}
      font={font}
      subLevelUIDs={subLevelUIDs}
      stackedUIDs={stackedUIDs}
    />
  )
}

export function PdfObjectiveMarkerPaths({
  markers,
  font,
  subLevelUIDs,
  stackedUIDs,
}: {
  markers: ObjectiveMarker[]
  font: OpenTypeFont | null
  subLevelUIDs?: ReadonlySet<string>
  stackedUIDs?: ReadonlySet<string>
}) {
  if (!markers.length) return null

  return (
    <>
      {markers.map((marker) => {
        const geometry = getObjectiveMarkerExportGeometry(marker)
        const colors = getObjectiveMarkerExportColors(
          marker,
          subLevelUIDs?.has(marker.uid),
        )
        const opacity = subLevelUIDs?.has(marker.uid)
          ? OPACITY_SUBLEVEL
          : stackedUIDs?.has(marker.uid)
            ? OPACITY_STACKED_OVERLAY
            : 1
        const text = getMarkerText(marker)
        const textPath = font
          ? font
              .getPath(
                text,
                geometry.textPosition.x -
                  font.getAdvanceWidth(text, geometry.textFontSize, {
                    kerning: true,
                  }) /
                    2,
                geometry.textPosition.y + geometry.textFontSize * 0.35,
                geometry.textFontSize,
                { kerning: true },
              )
              .toPathData(3)
          : null

        return (
          <G
            key={marker.uid}
            opacity={opacity === 1 ? undefined : opacity}
            transform={`translate(${geometry.center.x} ${geometry.center.y}) rotate(${geometry.rotationDegrees})`}
          >
            <Polygon
              points={pointsToString(geometry.outerPoints)}
              fill={colors.foreground}
            />
            <Polygon
              points={pointsToString(geometry.facePoints)}
              fill={colors.face}
            />
            {textPath && <Path d={textPath} fill={colors.foreground} />}
          </G>
        )
      })}
    </>
  )
}

export function PdfObjectiveMarkerLegend({
  markers,
  subLevelUIDs,
}: {
  markers: ObjectiveMarker[]
  subLevelUIDs?: ReadonlySet<string>
}) {
  const namedMarkers = markers.filter((marker) => marker.name?.trim())
  const font = useInterFont(namedMarkers.length > 0)
  return (
    <PdfObjectiveMarkerLegendPaths
      markers={namedMarkers}
      font={font}
      subLevelUIDs={subLevelUIDs}
    />
  )
}

export function PdfObjectiveMarkerLegendPaths({
  markers,
  font,
  subLevelUIDs,
}: {
  markers: ObjectiveMarker[]
  font: OpenTypeFont | null
  subLevelUIDs?: ReadonlySet<string>
}) {
  if (!markers.length) return null

  const fontSize = 9
  const layout = getObjectiveMarkerLegendLayout(markers, fontSize)
  const rowHeight = layout.rowHeight
  const leftPadding = fontSize * 0.5
  const nameX = leftPadding + layout.swatchWidth + fontSize
  const width = Math.max(
    120,
    ...markers.map((marker) => nameX + (marker.name?.length ?? 0) * fontSize),
  )
  const height = markers.length * rowHeight

  return (
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {markers.map((marker, index) => {
        const geometry = layout.geometries[index]
        const colors = getObjectiveMarkerExportColors(
          marker,
          subLevelUIDs?.has(marker.uid),
        )
        const rowY = index * rowHeight
        const markerText = getMarkerText(marker)
        const markerTextPath = font
          ? font
              .getPath(
                markerText,
                geometry.textPosition.x -
                  font.getAdvanceWidth(markerText, geometry.textFontSize, {
                    kerning: true,
                  }) /
                    2,
                geometry.textPosition.y + geometry.textFontSize * 0.35,
                geometry.textFontSize,
                { kerning: true },
              )
              .toPathData(3)
          : null
        const namePath = font
          ? font
              .getPath(
                marker.name ?? '',
                nameX,
                rowY + rowHeight / 2 + fontSize * 0.35,
                fontSize,
                { kerning: true },
              )
              .toPathData(3)
          : null
        return (
          <G key={marker.uid}>
            <G
              transform={`translate(${leftPadding + layout.swatchWidth / 2} ${rowY + rowHeight / 2}) scale(${layout.scales[index]})`}
            >
              <Polygon
                points={pointsToString(geometry.outerPoints)}
                fill={colors.foreground}
              />
              <Polygon
                points={pointsToString(geometry.facePoints)}
                fill={colors.face}
              />
              <Polygon
                points={pointsToString(geometry.outerPoints)}
                fill="none"
                stroke="#888888"
                strokeWidth={4}
              />
              {markerTextPath && (
                <Path d={markerTextPath} fill={colors.foreground} />
              )}
            </G>
            {namePath && <Path d={namePath} fill="#000000" />}
          </G>
        )
      })}
    </Svg>
  )
}
