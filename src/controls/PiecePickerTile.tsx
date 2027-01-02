import { Button } from '@/components/ui/button'
import { TouchHelp } from '@/components/ui/touch-help'
import { SimpleTooltip } from '@/components/ui/tooltip'
import { MdCheck } from 'react-icons/md'
import { penModeLabel, pickerGlyphs } from '../data/buildPickerFamilies'
import { HotkeyText } from './HotKeyText'
import { PiecePickerIcon } from './PiecePickerIcon'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'

export function PiecePickerTile({
  mode,
  current,
  hotkey,
  choose,
}: {
  mode: string
  current: string
  hotkey?: string
  choose: (mode: string) => void
}) {
  const label = penModeLabel(mode)
  const description = pickerGlyphs.get(mode)?.description
  const showHints = useHotkeyHintVisibility()
  const tile = (
    <Button
      variant={mode === current ? 'outline' : 'ghost'}
      aria-pressed={mode === current}
      aria-label={label}
      onClick={() => choose(mode)}
      className="piece-picker-tile relative h-auto min-h-11 w-full flex-col gap-1 whitespace-normal px-1 py-2 text-center text-xs leading-tight"
    >
      <PiecePickerIcon id={mode} />
      <span className="break-words">{label}</span>
      {hotkey && <HotkeyText text={hotkey} />}
      {mode === current && (
        <MdCheck aria-hidden="true" className="absolute top-1 right-1" />
      )}
    </Button>
  )
  if (!description) return tile
  if (showHints)
    return <SimpleTooltip title={description}>{tile}</SimpleTooltip>
  return (
    <TouchHelp label={label} text={description} className="picker-tile-help">
      {tile}
    </TouchHelp>
  )
}
