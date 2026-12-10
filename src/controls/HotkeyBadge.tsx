import { MdKeyboardCommandKey } from 'react-icons/md'
import { Badge } from '@/components/ui/misc'

type Props = {
  hotkey: string
}

const HotkeyBadge = ({ hotkey }: Props) => {
  return (
    <Badge content={hotkey}>
      <MdKeyboardCommandKey />
    </Badge>
  )
}

export default HotkeyBadge
