import { Button } from '@/components/ui/button'
import type { CameraControls } from '@react-three/drei'
import { type RefObject, useEffect } from 'react'
import { useBackButton } from '../hooks/useBackButton'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { PHONE_DOCK_QUERY, PHONE_LANDSCAPE_QUERY } from './buildDock/layout'
import type { useApplyHotkeys } from './useApplyHotkeys'
import UndoRedoButtonGroup from './UndoRedoButtonGroup'
import ViewingLevelInput from './ViewingLevelInput'
import { ResizeShiftPanel } from './ResizeShiftPanel'

export function ResizeShiftDock({
  actions,
  onClose,
  onMapLoad,
  cameraControlsRef,
}: {
  actions: ReturnType<typeof useApplyHotkeys>
  onClose: () => void
  onMapLoad: (frameMap?: boolean) => void
  cameraControlsRef?: RefObject<CameraControls>
}) {
  const isPhoneDock = useMediaQuery(PHONE_DOCK_QUERY)
  // The level is in the rail there, and the shift arrows make a ring.
  const landscape = useMediaQuery(PHONE_LANDSCAPE_QUERY)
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
        {!landscape && (
          <div className="dock-level">
            <ViewingLevelInput actions={actions} />
          </div>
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
        <ResizeShiftPanel
          onMapLoad={onMapLoad}
          ringCamera={landscape ? cameraControlsRef : undefined}
        />
      </div>
    </div>
  )
}
