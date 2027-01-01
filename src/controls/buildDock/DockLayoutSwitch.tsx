import { Button } from '@/components/ui/button'
import { LuGrid3X3, LuLayoutGrid, LuLayoutList } from 'react-icons/lu'
import { MdExpandLess, MdExpandMore } from 'react-icons/md'
import type { DockLayout } from './useDockLayout'

const LAYOUTS = [
  {
    id: 'categories',
    label: 'Categories',
    title: 'One category of pieces at a time',
    icon: <LuLayoutList aria-hidden="true" />,
  },
  {
    id: 'all',
    label: 'All',
    title: 'Every piece at once',
    icon: <LuLayoutGrid aria-hidden="true" />,
  },
  {
    id: 'condensed',
    label: 'Condensed',
    title: 'Every piece at once, as small as they go',
    icon: <LuGrid3X3 aria-hidden="true" />,
  },
] as const

/** Desktop: how the dock lays out its pieces. */
export function DockLayoutSwitch({
  layout,
  onChange,
  fold,
}: {
  layout: DockLayout
  onChange: (layout: DockLayout) => void
  /** The families' row has its own fold button, and is gone here. */
  fold?: { folded: boolean; toggle: () => void }
}) {
  return (
    <div className="dock-layout">
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend layout */}
      <div role="group" aria-label="Dock layout">
        {LAYOUTS.map(({ id, label, title, icon }) => (
          <Button
            key={id}
            variant="ghost"
            aria-label={label}
            aria-pressed={id === layout}
            title={title}
            onClick={() => onChange(id)}
          >
            {icon}
            <span>{label}</span>
          </Button>
        ))}
      </div>
      {fold && (
        <Button
          variant="ghost"
          className="dock-fold"
          aria-label={fold.folded ? 'Unfold dock' : 'Fold dock'}
          aria-expanded={!fold.folded}
          title={fold.folded ? 'Unfold the dock' : 'Fold the dock'}
          onClick={fold.toggle}
        >
          {fold.folded ? <MdExpandLess /> : <MdExpandMore />}
        </Button>
      )}
    </div>
  )
}
