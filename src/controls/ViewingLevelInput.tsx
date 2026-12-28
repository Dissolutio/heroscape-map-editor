import { IconButton } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useEffect, useMemo, useState } from 'react'
import { MdAdd, MdRemove } from 'react-icons/md'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
import useBoundStore from '../store/store'
import { getBirdsEyeDisplayedLevels } from '../data/birdsEyeVisibility'
import { getOverlayPageLayers } from '../pdf-svg-shared/overlayStack'
import {
  getBoardPiecesMaxLevel,
  getCycleableLevels,
  getOverlayLevel,
} from '../utils/map-utils'
import { useHotkeyConfig } from './useHotkeyConfig'
import { getLevelBars, getLevelStack } from './levelStack'
import type { useApplyHotkeys } from './useApplyHotkeys'

export default function ViewingLevelInput({
  actions,
}: {
  actions: ReturnType<typeof useApplyHotkeys>
}) {
  const [levelDraft, setLevelDraft] = useState<string | null>(null)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const toggleViewingLevel = useBoundStore((s) => s.toggleViewingLevel)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const objectiveMarkers = useBoundStore((s) => s.hexMap.objectiveMarkers)
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  const isPdfOpen = useBoundStore((s) => s.isPdfOpen)
  const isBirdsEye = useBoundStore(
    (s) => s.cameraMode === 'birdsEye' && !s.is2DOpen && !s.isPdfOpen,
  )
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
  const allowedMaxLevel = isBirdsEye
    ? actions.birdsEyeMaxViewingLevel
    : canViewLegend
      ? legendLevel
      : is2DOverlayLevelEnabled && is2DOpen && !isPdfOpen
        ? legendLevel - 1
        : maxLevel
  const cycleableLevels = getCycleableLevels(
    boardPieces,
    boardHexes,
    canViewLegend,
    overlayPageCount,
  )
    .filter((level) => level <= allowedMaxLevel)
    .concat(
      isBirdsEye && viewingLevel > maxLevel ? [viewingLevel] : [],
      isBirdsEye ? [allowedMaxLevel] : [],
    )
    .filter((level, index, levels) => levels.indexOf(level) === index)
    .sort((a, b) => a - b)
  const currentLevelIndex = cycleableLevels.indexOf(viewingLevel)
  const canStepDown = isBirdsEye
    ? actions.canDecrementViewingLevel
    : currentLevelIndex > 0
  const canStepUp = isBirdsEye
    ? actions.canIncrementViewingLevel
    : currentLevelIndex >= 0 && currentLevelIndex < cycleableLevels.length - 1
  const isLegendLevel = canViewLegend && viewingLevel === legendLevel
  const pieceLevels = useMemo(
    () => [...getBirdsEyeDisplayedLevels({ boardHexes, boardPieces }).values()],
    [boardHexes, boardPieces],
  )
  // Levels above the map in the Print view hold overlays, so are not empty.
  const levelBars = getLevelBars(
    getLevelStack(cycleableLevels),
    pieceLevels,
    is2DOpen ? Number.POSITIVE_INFINITY : maxLevel,
  )
  const getLevelTitle = ({
    level,
    count,
    isAboveMap,
  }: (typeof levelBars)[0]) => {
    if (canViewLegend && level === legendLevel) return 'Legend'
    if (isAboveMap) return `Level ${level}: empty, above the map`
    if (is2DOpen && level > maxLevel) return `Level ${level}: overlays`
    if (count === 0) return `Level ${level}: empty`
    return `Level ${level}: ${count} ${count === 1 ? 'piece' : 'pieces'}`
  }
  const { hotkeyLookup } = useHotkeyConfig()
  const showHotkeyHints = useHotkeyHintVisibility()
  // Adjust viewing level down when it's over the allowed max (allow overlay level when toggle is enabled)
  useEffect(() => {
    if (viewingLevel > (allowedMaxLevel ?? 0)) {
      toggleViewingLevel(allowedMaxLevel ?? 0)
    }
  }, [viewingLevel, allowedMaxLevel, toggleViewingLevel])
  const stepLevel = (direction: -1 | 1) => {
    if (direction === 1) actions.incrementViewingLevel()
    else actions.decrementViewingLevel()
  }

  const applyLevel = (text: string) => {
    const value = text.trim()
    if (value.toLowerCase() === 'legend' && canViewLegend) {
      toggleViewingLevel(legendLevel)
      return
    }
    const entered = Number.parseFloat(value)
    if (Number.isNaN(entered)) return
    const direction = Math.sign(entered - viewingLevel)
    const nearest = cycleableLevels.reduce((best, level) => {
      const distance = Math.abs(level - entered)
      const bestDistance = Math.abs(best - entered)
      return distance < bestDistance ||
        (distance === bestDistance &&
          (direction > 0 ? level > best : direction < 0 && level < best))
        ? level
        : best
    }, cycleableLevels[0] ?? 0)
    toggleViewingLevel(nearest)
  }
  return (
    <div className="viewing-level-control">
      <div
        className={cn(
          'viewing-level-input w-full max-w-[290px] rounded-md border p-[0.5em]',
          viewingLevel < maxLevel
            ? 'border-primary/50'
            : 'border-[var(--transparent-border)]',
        )}
      >
        <div className="viewing-level-desktop">
          <div className="flex items-center gap-3">
            <div className="flex min-w-0 grow flex-col items-start">
              <label
                htmlFor="viewing-level"
                className="text-muted-foreground text-xs"
              >
                Level
              </label>
              <input
                id="viewing-level"
                aria-label="Viewing level"
                data-slot="input"
                className={cn(
                  isLegendLevel && '!text-3xl',
                  'w-full min-w-0 border-0 border-transparent border-b bg-transparent py-0 font-medium text-foreground text-[56px] leading-none outline-none focus:border-primary focus:border-b-2',
                )}
                value={levelDraft ?? (isLegendLevel ? 'Legend' : viewingLevel)}
                onChange={(event) => {
                  const value = event.currentTarget.value
                  setLevelDraft(value)
                  if (
                    (cycleableLevels.includes(Number(value)) &&
                      value.trim() !== '') ||
                    (canViewLegend && value.trim().toLowerCase() === 'legend')
                  ) {
                    applyLevel(value)
                  }
                }}
                onFocus={(event) => event.currentTarget.select()}
                onBlur={() => {
                  if (levelDraft !== null) applyLevel(levelDraft)
                  setLevelDraft(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur()
                  // The browser would step by 0.5, to levels this map may not
                  // have.
                  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                    event.preventDefault()
                    setLevelDraft(null)
                    const direction = event.key === 'ArrowUp' ? 1 : -1
                    if (direction === 1 ? canStepUp : canStepDown) {
                      stepLevel(direction)
                    }
                  }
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
              {!isLegendLevel && (
                <p className="m-0 text-muted-foreground text-xs">{`of ${maxLevel}${is2DOverlayLevelEnabled && is2DOpen ? ` (overlay ${overlayLevel})` : ''}`}</p>
              )}
            </div>
            <div className="level-stack flex max-h-28 flex-col-reverse gap-0.5 overflow-auto">
              {levelBars.map((bar) => (
                <button
                  key={bar.level}
                  type="button"
                  aria-label={`View level ${bar.level}`}
                  aria-current={bar.level === viewingLevel ? 'true' : undefined}
                  title={getLevelTitle(bar)}
                  onClick={() => toggleViewingLevel(bar.level)}
                  className="flex h-1.5 w-9 shrink-0 justify-center rounded-sm"
                >
                  <span
                    className="level-bar h-full rounded-sm"
                    data-shown={bar.level <= viewingLevel}
                    data-above={bar.isAboveMap}
                    style={{ width: `${bar.width * 100}%` }}
                  />
                </button>
              ))}
            </div>
            <div className="flex flex-col gap-1">
              <IconButton
                aria-label="Level Up"
                title="View one level up"
                disabled={!canStepUp}
                onClick={() => stepLevel(1)}
              >
                <MdAdd />
              </IconButton>
              <IconButton
                aria-label="Level Down"
                title="View one level down"
                disabled={!canStepDown}
                onClick={() => stepLevel(-1)}
              >
                <MdRemove />
              </IconButton>
            </div>
          </div>
          {viewingLevel < maxLevel && (
            <span className="sr-only">Higher levels are hidden</span>
          )}
          {showHotkeyHints && (
            <span className="text-xs text-muted-foreground">
              Hotkeys: {hotkeyLookup.incrementViewingLevel?.toUpperCase()},{' '}
              {hotkeyLookup.decrementViewingLevel?.toUpperCase()}
            </span>
          )}
        </div>
        <fieldset className="touch-viewing-level-stepper border-0 p-0">
          <legend className="sr-only">Viewing level</legend>
          <IconButton
            aria-label="Level Down"
            title="View one level down"
            disabled={!canStepDown}
            onClick={() => stepLevel(-1)}
          >
            <MdRemove />
          </IconButton>
          <div className="flex flex-col items-center gap-1">
            <span
              className="text-[32px] leading-none tabular-nums"
              role="status"
              aria-label="Viewing level"
            >
              {isLegendLevel ? 'Legend' : viewingLevel}
            </span>
            <span aria-hidden="true" className="level-stack-mini">
              {levelBars.map((bar) => (
                <span
                  key={bar.level}
                  className="level-bar"
                  data-shown={bar.level <= viewingLevel}
                  data-above={bar.isAboveMap}
                  style={{ width: `${bar.width * 100}%` }}
                />
              ))}
            </span>
          </div>
          <IconButton
            aria-label="Level Up"
            title="View one level up"
            disabled={!canStepUp}
            onClick={() => stepLevel(1)}
          >
            <MdAdd />
          </IconButton>
        </fieldset>
      </div>
    </div>
  )
}
