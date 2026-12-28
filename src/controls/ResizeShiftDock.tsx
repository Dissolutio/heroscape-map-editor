import { Button } from '@/components/ui/button'
import { useEffect } from 'react'
import { useBackButton } from '../hooks/useBackButton'
import useBoundStore from '../store/store'
import { MobileQuickActions } from './MobileQuickActions'
import type { useApplyHotkeys } from './useApplyHotkeys'
import UndoRedoButtonGroup from './UndoRedoButtonGroup'
import ViewingLevelInput from './ViewingLevelInput'
import { ResizeShiftPanel } from './ResizeShiftPanel'

export function ResizeShiftDock({
  actions,
  onClose,
  onMapLoad,
}: {
  actions: ReturnType<typeof useApplyHotkeys>
  onClose: () => void
  onMapLoad: () => void
}) {
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  useBackButton(true, onClose)

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('[role=dialog]'))
        return
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
    window.addEventListener('keydown', onEscape, true)
    return () => window.removeEventListener('keydown', onEscape, true)
  }, [onClose])

  return (
    <div
      className="dock-resize-shift"
      data-testid="resize-shift-dock"
      data-view={is2DOpen ? '2d' : '3d'}
    >
      <div className="dock-resize-shift-header">
        {is2DOpen ? (
          <>
            <MobileQuickActions actions={actions} />
            <div className="dock-level">
              <ViewingLevelInput actions={actions} />
            </div>
          </>
        ) : (
          <>
            <UndoRedoButtonGroup compact />
            <div className="dock-level">
              <ViewingLevelInput actions={actions} />
            </div>
          </>
        )}
        <Button
          aria-label="Done"
          className="min-h-11 min-w-11"
          onClick={onClose}
          variant="outline"
        >
          Done
        </Button>
      </div>
      <div className="dock-resize-shift-body">
        <ResizeShiftPanel onMapLoad={onMapLoad} />
      </div>
    </div>
  )
}
