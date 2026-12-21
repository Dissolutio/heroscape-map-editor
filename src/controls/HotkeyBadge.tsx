import { MdKeyboardCommandKey } from 'react-icons/md'
import { Badge } from '@/components/ui/misc'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'

type Props = {
  hotkey: string
}

const HotkeyBadge = ({ hotkey }: Props) => {
  const showHotkeyHints = useHotkeyHintVisibility()
  if (!showHotkeyHints) return null

  return (
    <Badge content={hotkey}>
      <MdKeyboardCommandKey />
    </Badge>
  )
}

export default HotkeyBadge
