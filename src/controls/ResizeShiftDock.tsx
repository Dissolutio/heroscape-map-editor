import { Button } from '@/components/ui/button'
import { useEffect } from 'react'
import { useBackButton } from '../hooks/useBackButton'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { PHONE_DOCK_QUERY } from './buildDock/layout'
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
  onMapLoad: (frameMap?: boolean) => void
}) {
  const isPhoneDock = useMediaQuery(PHONE_DOCK_QUERY)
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
    <div className="dock-resize-shift" data-testid="resize-shift-dock">
      <div className="dock-resize-shift-header">
        {!isPhoneDock && <UndoRedoButtonGroup compact />}
        <div className="dock-level">
          <ViewingLevelInput actions={actions} />
        </div>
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
