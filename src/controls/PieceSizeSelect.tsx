import { PieceFootprintPreview } from './PieceFootprintPreview'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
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

export default function PieceSizeSelect() {
  const pieceSize = useBoundStore((s) => s.pieceSize)
  const penMode = useBoundStore((s) => s.penMode)
  const togglePieceSize = useBoundStore((s) => s.togglePieceSize)
  const flatPieceSizes = useBoundStore((s) => s.flatPieceSizes)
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
    togglePieceSize(Number.parseInt(value))
  }
  if (flatPieceSizes.length <= 1) return null
  return (
    <div className="build-size-control rounded-md border p-2">
      <ToggleGroup
        value={`${pieceSize}`}
        onValueChange={handleChange}
        aria-label="piece select for current pen mode"
        className="flex-wrap items-center gap-1 border-0"
      >
        <span>Piece size:</span>
        {familyHotkey && <HotkeyText text={familyHotkey} />}
        <span className="flex w-full flex-wrap gap-1">
          {flatPieceSizes.map((s) => {
            const key = hotkeyMap.get(String(s)) ?? ''
            const hotkeyText = key
              ? (hotkeyLookup[`togglePieceSize${key}`] ?? key)
              : ''
            const variant = isVariantFamily
              ? getPieceVariantForPenMode(penMode, s)
              : undefined
            const label = variant
              ? `${variant.size} hex, ${variant.variantLabel ?? variant.title}`
              : `${s}-hex sized piece`

            return (
              <ToggleGroupItem
                key={s}
                className="build-size-button min-h-11 min-w-11 rounded-md border px-1"
                value={`${s}`}
                aria-label={`${s}, ${label}`}
                title={
                  showHotkeyHints ? `${label} [hotkey ${key || 'none'}]` : label
                }
              >
                <PieceFootprintPreview
                  inventoryID={getPieceIDForPenMode(penMode, s)}
                  rotation={0}
                  sized
                />
                {variant && (
                  <span className="text-xs">
                    {variant.variantLabel ?? variant.title}
                  </span>
                )}
                {showHotkeyHints && <HotkeyText text={hotkeyText} />}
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
