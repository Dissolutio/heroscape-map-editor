import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  getPieceVariantForPenMode,
  isObstacleVariantFamily,
} from '../data/flatPieceSizes'
import { PEN_MODE_ACTION_TARGETS } from '../data/hotkeys'
import { piecesSoFar } from '../data/pieces'
import useBoundStore from '../store/store'
import { HotkeyText } from './HotKeyText'
import { getPieceSizeHotkeyMap } from './useApplyHotkeys'
import { useHotkeyConfig } from './useHotkeyConfig'

export default function PieceSizeSelect() {
  const pieceSize = useBoundStore((s) => s.pieceSize)
  const penMode = useBoundStore((s) => s.penMode)
  const togglePieceSize = useBoundStore((s) => s.togglePieceSize)
  const flatPieceSizes = useBoundStore((s) => s.flatPieceSizes)
  const { hotkeyLookup } = useHotkeyConfig()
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
  const isSizes = flatPieceSizes?.length > 0
  return (
    <div
      style={{
        margin: '10px 20px',
        padding: '0.5em',
        border: '1px solid var(--transparent-border)',
      }}
    >
      <ToggleGroup
        disabled={!isSizes}
        value={`${pieceSize}`}
        onValueChange={handleChange}
        aria-label="piece select for current pen mode"
        className="flex-wrap items-center gap-1 border-0"
      >
        <span>Piece size:</span>
        {familyHotkey && <HotkeyText text={familyHotkey} />}
        <span>
          {isSizes ? (
            flatPieceSizes.map((s) => {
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
                  className="min-w-10 rounded-md border"
                  value={`${s}`}
                  aria-label={`${s}, ${label}`}
                  title={`${label} [hotkey ${key || 'none'}]`}
                >
                  {variant ? `${s}. ${label}` : s}
                  <HotkeyText text={hotkeyText} />
                </ToggleGroupItem>
              )
            })
          ) : (
            <ToggleGroupItem
              value={`${0}`}
              disabled
              className="min-w-10 rounded-md border"
            >
              -
            </ToggleGroupItem>
          )}
          {cyclesVariants && (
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
