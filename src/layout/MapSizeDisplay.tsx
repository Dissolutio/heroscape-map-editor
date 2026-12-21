import { useMemo } from 'react'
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
}: {
  hexMap: MapPhysicalSizeInput
  showDiagram?: boolean
  hint?: string
}) {
  const size = useMemo(() => getMapPhysicalSize(hexMap), [hexMap])
  const summary = formatMapPhysicalSize(size)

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
          <MapSizeDiagram
            ariaLabel={summary}
            isHexagon={hexMap.shape === 'hexagon'}
            size={size}
          />
        </div>
      )}
      {hint && <span className="text-muted-foreground text-xs">{hint}</span>}
    </div>
  )
}
