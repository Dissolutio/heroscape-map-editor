import { cn } from '@/lib/utils'
import { useEffect } from 'react'
import useBoundStore from '../store/store'
import { getOverlayPageLayers } from '../pdf-svg-shared/overlayStack'
import {
  getBoardPiecesMaxLevel,
  getCycleableLevels,
  getOverlayLevel,
} from '../utils/map-utils'
import { useHotkeyConfig } from './useHotkeyConfig'

export default function ViewingLevelInput() {
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const toggleViewingLevel = useBoundStore((s) => s.toggleViewingLevel)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const objectiveMarkers = useBoundStore((s) => s.hexMap.objectiveMarkers)
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  const isPdfOpen = useBoundStore((s) => s.isPdfOpen)
  const isShowPieceKey = useBoundStore((s) => s.isShowPdfPieceLegend)
  const is2DOverlayLevelEnabled = useBoundStore(
    (s) => s.is2DOverlayLevelEnabled,
  )
  const maxLevel = getBoardPiecesMaxLevel(boardPieces, boardHexes)
  const overlayLevel = getOverlayLevel(boardPieces, boardHexes)
  const overlayPageCount = getOverlayPageLayers(
    boardPieces,
    objectiveMarkers,
  ).length
  const canViewLegend =
    is2DOpen && !isPdfOpen && isShowPieceKey && boardPieces.length > 0
  const legendLevel = overlayLevel + overlayPageCount
  const allowedMaxLevel = canViewLegend
    ? legendLevel
    : is2DOverlayLevelEnabled && is2DOpen && !isPdfOpen
      ? legendLevel - 1
      : maxLevel
  const cycleableLevels = getCycleableLevels(
    boardPieces,
    boardHexes,
    canViewLegend,
    overlayPageCount,
  ).filter((level) => level <= allowedMaxLevel)
  const isLegendLevel = canViewLegend && viewingLevel === legendLevel
  const { hotkeyLookup } = useHotkeyConfig()
  // Adjust viewing level down when it's over the allowed max (allow overlay level when toggle is enabled)
  useEffect(() => {
    if (viewingLevel > (allowedMaxLevel ?? 0)) {
      toggleViewingLevel(allowedMaxLevel ?? 0)
    }
  }, [viewingLevel, allowedMaxLevel, toggleViewingLevel])

  return (
    <div
      className={cn(
        'w-[250px] border p-[0.5em]',
        // show user when they are viewing a lower level, highlight input yellow
        viewingLevel < maxLevel
          ? 'border-warning shadow-[3px_0_3px_#ffeb3b,-3px_0_3px_#ffeb3b]'
          : 'border-[var(--transparent-border)]',
      )}
    >
      <div className="grid grid-cols-12 items-center gap-4">
        <div className={isLegendLevel ? 'col-span-4' : 'col-span-5'}>
          <div className="flex flex-col items-center">
            <span title={`Use "page up"/"page down" hotkeys to change`}>
              Viewing level:
            </span>
            <span className="text-[0.6em] text-[var(--sub-white)]">
              Hotkeys:{' '}
              {`${(hotkeyLookup.incrementViewingLevel)?.toUpperCase()}`},{' '}
              {`${(hotkeyLookup.decrementViewingLevel)?.toUpperCase()}`}
            </span>
          </div>
        </div>
        <div className={isLegendLevel ? 'col-span-5' : 'col-span-3'}>
          <input
            data-slot="input"
            className="w-full border-0 border-muted-foreground border-b bg-transparent py-1 text-foreground text-sm outline-none focus:border-primary focus:border-b-2"
            value={isLegendLevel ? 'Legend' : viewingLevel}
            onChange={(event) => {
              const value = event.target.value.trim()
              if (value.toLowerCase() === 'legend' && canViewLegend) {
                toggleViewingLevel(legendLevel)
                return
              }
              const entered = Number.parseFloat(value)
              if (Number.isNaN(entered)) return
              // snap freeform/step input to the nearest valid whole or half-fluid level
              const direction = Math.sign(entered - viewingLevel)
              const nearest = cycleableLevels.reduce((best, level) => {
                const distance = Math.abs(level - entered)
                const bestDistance = Math.abs(best - entered)
                return distance < bestDistance ||
                  (distance === bestDistance &&
                    (direction > 0
                      ? level > best
                      : direction < 0 && level < best))
                  ? level
                  : best
              }, cycleableLevels[0] ?? 0)
              toggleViewingLevel(nearest)
            }}
            {...(canViewLegend
              ? { inputMode: 'decimal' as const, type: 'text' }
              : {
                  step: 0.5,
                  min: 0,
                  max: allowedMaxLevel ?? 0,
                  type: 'number',
                })}
          />
        </div>
        <div className={isLegendLevel ? 'col-span-3' : 'col-span-4'}>
          {!isLegendLevel && (
            <p
              id="input-slider"
              className="m-0"
            >{`of ${maxLevel}${is2DOverlayLevelEnabled && is2DOpen ? ` (overlay ${overlayLevel})` : ''}`}</p>
          )}
        </div>
      </div>
    </div>
  )
}
