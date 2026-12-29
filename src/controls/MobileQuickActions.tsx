import { IconButton } from '@/components/ui/button'
import { MdAdd, MdRemove } from 'react-icons/md'
import useBoundStore from '../store/store'
import type { useApplyHotkeys } from './useApplyHotkeys'
import UndoRedoButtonGroup from './UndoRedoButtonGroup'

export function MobileQuickActions({
  actions,
  showUndoRedo = true,
}: {
  actions: ReturnType<typeof useApplyHotkeys>
  showUndoRedo?: boolean
}) {
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)

  return (
    <div
      role="toolbar"
      aria-label="Mobile build actions"
      className="mobile-quick-actions"
    >
      {is2DOpen && showUndoRedo && <UndoRedoButtonGroup compact />}
      <IconButton
        aria-label="Level Down"
        title="View one level down"
        className="size-11"
        disabled={!actions.canDecrementViewingLevel}
        onClick={actions.decrementViewingLevel}
      >
        <MdRemove />
      </IconButton>
      <span role="status" aria-label="Viewing level">
        {viewingLevel}
      </span>
      <IconButton
        aria-label="Level Up"
        title="View one level up"
        className="size-11"
        disabled={!actions.canIncrementViewingLevel}
        onClick={actions.incrementViewingLevel}
      >
        <MdAdd />
      </IconButton>
    </div>
  )
}
