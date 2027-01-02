import { categoryLabel } from '../../data/categoryIcons'
import useBoundStore from '../../store/store'
import { Button } from '@/components/ui/button'
import { MdExpandLess, MdExpandMore } from 'react-icons/md'
import { PiecePickerIcon } from '../PiecePickerIcon'

/** Desktop: every family, always in view. */
export function DockFamilies({
  names,
  open,
  folded,
  onOpen,
  onFold,
}: {
  names: string[]
  open: string
  folded: boolean
  onOpen: (name: string) => void
  onFold: () => void
}) {
  const includeVC = useBoundStore((s) => s.includeVCContent)
  return (
    <div className="dock-families">
      <nav aria-label="Dock families">
        {names.map((name) => (
          <Button
            key={name}
            variant="ghost"
            className="dock-family"
            data-family={name}
            aria-pressed={!folded && name === open}
            onClick={() => onOpen(name)}
          >
            <PiecePickerIcon id="" family={name} />
            <span>{categoryLabel(name, includeVC)}</span>
          </Button>
        ))}
      </nav>
      <Button
        variant="ghost"
        className="dock-fold"
        aria-label={folded ? 'Unfold dock' : 'Fold dock'}
        aria-expanded={!folded}
        title={folded ? 'Unfold the dock' : 'Fold the dock'}
        onClick={onFold}
      >
        {folded ? <MdExpandLess /> : <MdExpandMore />}
      </Button>
    </div>
  )
}
