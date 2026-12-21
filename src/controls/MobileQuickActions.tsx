import { Button, IconButton } from '@/components/ui/button'
import { MdAdd, MdRemove, MdScreenRotationAlt } from 'react-icons/md'
import useBoundStore from '../store/store'
import type { useApplyHotkeys } from './useApplyHotkeys'
import UndoRedoButtonGroup from './UndoRedoButtonGroup'

type QuickActions = ReturnType<typeof useApplyHotkeys>

export function MobileQuickActions({ actions }: { actions: QuickActions }) {
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)

  return (
    <div
      role="toolbar"
      aria-label="Mobile build actions"
      className="mobile-quick-actions"
    >
      <UndoRedoButtonGroup compact />
      {!is2DOpen && (
        <Button
          variant="plain"
          aria-label="Rotate Piece"
          className="min-h-11 gap-1 px-2"
          disabled={!actions.canRotatePiece}
          onClick={actions.cycleNextPieceRotation}
        >
          <MdScreenRotationAlt aria-hidden />
          <span>Rotate</span>
        </Button>
      )}
      <IconButton
        aria-label="Level Down"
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
        className="size-11"
        disabled={!actions.canIncrementViewingLevel}
        onClick={actions.incrementViewingLevel}
      >
        <MdAdd />
      </IconButton>
    </div>
  )
}
