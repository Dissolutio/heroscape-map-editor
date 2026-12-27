import { useMemo } from 'react'
import { InfiniteMapDiagram } from './InfiniteMapDiagram'
import {
  formatMapPhysicalSize,
  getMapPhysicalSize,
  type MapPhysicalSizeInput,
} from '../utils/mapPhysicalSize'
import { MapSizeDiagram } from './MapSizeDiagram'

export function MapSizeDisplay({
  hexMap,
  showDiagram = false,
  hint,
  builtArea,
}: {
  hexMap: MapPhysicalSizeInput
  showDiagram?: boolean
  hint?: string
  builtArea?: { width: number; length: number }
}) {
  const size = useMemo(
    () =>
      hexMap.shape === 'infinite' ? undefined : getMapPhysicalSize(hexMap),
    [hexMap],
  )
  const summary = size
    ? formatMapPhysicalSize(size)
    : `Infinite${
        builtArea
          ? ` · Built area ${builtArea.width} × ${builtArea.length} hexes`
          : ''
      }`

  return (
    <div className="flex flex-col gap-1">
      <p
        aria-live="polite"
        data-testid="map-size-summary"
        className="m-0 text-sm"
      >
        {summary}
      </p>
      {showDiagram && (
        <div className="flex w-full justify-center">
          {size ? (
            <MapSizeDiagram
              ariaLabel={summary}
              isHexagon={hexMap.shape === 'hexagon'}
              size={size}
            />
          ) : (
            <InfiniteMapDiagram ariaLabel="Infinite map showing a small built area on an expanding grid" />
          )}
        </div>
      )}
      {hint && size && (
        <span className="text-muted-foreground text-xs">{hint}</span>
      )}
    </div>
  )
}
