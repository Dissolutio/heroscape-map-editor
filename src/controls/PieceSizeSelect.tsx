import { getPieceSizeLabel } from './pieceSizeLabel'
import { PieceFootprintPreview } from './PieceFootprintPreview'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  getNewPieceSizeForPenMode,
  getPieceVariantForPenMode,
  getPieceIDForPenMode,
  isObstacleVariantFamily,
} from '../data/flatPieceSizes'
import { PEN_MODE_ACTION_TARGETS } from '../data/hotkeys'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import { HotkeyText } from './HotKeyText'
import { getPieceSizeHotkeyMap } from './useApplyHotkeys'
import { useHotkeyConfig } from './useHotkeyConfig'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'

export default function PieceSizeSelect({ penMode }: { penMode: string }) {
  const pieceSize = useBoundStore((s) => s.pieceSize)
  const activePenMode = useBoundStore((s) => s.penMode)
  const lastPenSize = useBoundStore((s) => s.lastPenSize)
  const togglePieceSize = useBoundStore((s) => s.togglePieceSize)
  const activePieceSizes = useBoundStore((s) => s.flatPieceSizes)
  const isActiveMode = penMode === activePenMode
  const displayedSize = isActiveMode ? pieceSize : lastPenSize
  const flatPieceSizes = isActiveMode
    ? activePieceSizes
    : getNewPieceSizeForPenMode(penMode, activePenMode, displayedSize).newSizes
  const { hotkeyLookup } = useHotkeyConfig()
  const showHotkeyHints = useHotkeyHintVisibility()
  const isVariantFamily = isObstacleVariantFamily(penMode)
  const cyclesVariants = isVariantFamily && flatPieceSizes.length > 5
  const hotkeyMap = getPieceSizeHotkeyMap(flatPieceSizes, isVariantFamily)
  const familyAction = isVariantFamily
    ? Object.entries(PEN_MODE_ACTION_TARGETS).find(
        ([, mode]) =>
          piecesSoFar[mode]?.pieceSizeFamily ===
          piecesSoFar[penMode]?.pieceSizeFamily,
      )?.[0]
    : undefined
  const familyHotkey = familyAction ? hotkeyLookup[familyAction] : undefined
  const handleChange = (value: string) => {
    const size = Number.parseInt(value)
    if (isActiveMode) {
      togglePieceSize(size)
    } else {
      useBoundStore.getState().togglePenMode(penMode, { preferredSize: size })
    }
  }
  if (flatPieceSizes.length <= 1) return null
  return (
    <div className="build-size-control rounded-md border p-2">
      <ToggleGroup
        value={`${displayedSize}`}
        onValueChange={handleChange}
        aria-label="piece select for current pen mode"
        className="flex-wrap items-center gap-1 border-0"
      >
        <span className="build-size-label">Piece size:</span>
        {familyHotkey && <HotkeyText text={familyHotkey} />}
        <span className="build-size-options flex w-full flex-wrap gap-1">
          {flatPieceSizes.map((s) => {
            const key = hotkeyMap.get(String(s)) ?? ''
            const hotkeyText = key
              ? (hotkeyLookup[`togglePieceSize${key}`] ?? key)
              : ''
            const variant = isVariantFamily
              ? getPieceVariantForPenMode(penMode, s)
              : undefined
            const { description, accessibleName } = getPieceSizeLabel(
              s,
              variant,
            )

            return (
              <ToggleGroupItem
                key={s}
                className="build-size-button relative min-h-11 min-w-11 rounded-md border px-1"
                value={`${s}`}
                aria-label={accessibleName}
                title={
                  showHotkeyHints
                    ? `${description} [hotkey ${key || 'none'}]`
                    : description
                }
              >
                <PieceFootprintPreview
                  inventoryID={getPieceIDForPenMode(penMode, s)}
                  rotation={0}
                  sized
                />
                {variant && (
                  <span className="build-variant-label text-xs">
                    {variant.variantLabel ?? variant.title}
                  </span>
                )}
                {showHotkeyHints && hotkeyText && (
                  <span className="build-size-hint">
                    <HotkeyText text={hotkeyText} />
                  </span>
                )}
              </ToggleGroupItem>
            )
          })}
          {cyclesVariants && showHotkeyHints && (
            <span>
              {hotkeyLookup.togglePieceSize1} cycles forward;{' '}
              {hotkeyLookup.cyclePieceVariantBackward} cycles backward
            </span>
          )}
        </span>
      </ToggleGroup>
    </div>
  )
}
