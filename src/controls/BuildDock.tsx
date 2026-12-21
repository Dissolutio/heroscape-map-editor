import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import { Button } from '@/components/ui/button'
import { useEffect, useRef, useState } from 'react'
import useBoundStore from '../store/store'
import { MobileQuickActions } from './MobileQuickActions'
import PenModeControls, { penModeLabel } from './PenModeControls'
import PieceSizeSelect from './PieceSizeSelect'
import RotationSelect from './RotationSelect'
import ViewingLevelInput from './ViewingLevelInput'
import ObjectiveMarkerControls from './ObjectiveMarkerControls'
import type { useApplyHotkeys } from './useApplyHotkeys'

export function BuildDock({
  actions,
}: {
  actions: ReturnType<typeof useApplyHotkeys>
}) {
  const penMode = useBoundStore((s) => s.penMode)
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  const pieceSize = useBoundStore((s) => s.pieceSize)
  const markerSize = useBoundStore((s) => s.objectiveMarkerDraft.size)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const activeSize =
    penMode === OBJECTIVE_MARKER_PEN_MODE ? markerSize : pieceSize
  const [expanded, setExpanded] = useState(false)
  const handleRef = useRef<HTMLButtonElement>(null)
  const gesture = useRef<{
    id: number
    x: number
    y: number
  } | null>(null)
  const cancelledPointer = useRef<number | null>(null)
  const suppressClick = useRef(false)

  useEffect(() => {
    const pointerDown = (event: PointerEvent) => {
      if (gesture.current && event.pointerId !== gesture.current.id) {
        cancelledPointer.current = gesture.current.id
        gesture.current = null
        suppressClick.current = true
      }
    }
    const clearCancelledPointer = (id: number) => {
      if (cancelledPointer.current !== id) return false
      cancelledPointer.current = null
      window.setTimeout(() => {
        suppressClick.current = false
      }, 0)
      return true
    }
    const pointerUp = (event: PointerEvent) => {
      if (clearCancelledPointer(event.pointerId)) return
      const start = gesture.current
      if (!start || event.pointerId !== start.id) return
      gesture.current = null
      const dx = event.clientX - start.x
      const dy = event.clientY - start.y
      if (Math.abs(dy) < 40 || Math.abs(dy) <= Math.abs(dx)) return
      suppressClick.current = true
      setExpanded(dy < 0)
      if (dy > 0) handleRef.current?.focus()
      window.setTimeout(() => {
        suppressClick.current = false
      }, 0)
    }
    const pointerCancel = (event: PointerEvent) => {
      if (gesture.current?.id === event.pointerId) gesture.current = null
      clearCancelledPointer(event.pointerId)
    }
    window.addEventListener('pointerdown', pointerDown)
    window.addEventListener('pointerup', pointerUp)
    window.addEventListener('pointercancel', pointerCancel)
    return () => {
      window.removeEventListener('pointerdown', pointerDown)
      window.removeEventListener('pointerup', pointerUp)
      window.removeEventListener('pointercancel', pointerCancel)
    }
  }, [])

  return (
    <section
      aria-label="Build dock"
      tabIndex={-1}
      className="build-controls-container"
      data-expanded={expanded}
      onKeyDown={(event) => {
        if (
          expanded &&
          event.key === 'Escape' &&
          !event.defaultPrevented &&
          !(event.target as HTMLElement).closest('[aria-expanded="true"]')
        ) {
          event.stopPropagation()
          setExpanded(false)
          handleRef.current?.focus()
        }
      }}
    >
      <MobileQuickActions actions={actions} />
      <Button
        ref={handleRef}
        variant="plain"
        className="build-sheet-handle"
        aria-label="Build picker"
        aria-expanded={expanded}
        aria-controls="build-picker-contents"
        onPointerDown={(event) => {
          if (event.pointerType === 'touch' && event.isPrimary) {
            gesture.current = {
              id: event.pointerId,
              x: event.clientX,
              y: event.clientY,
            }
          }
        }}
        onClick={() => {
          if (!suppressClick.current) setExpanded((value) => !value)
        }}
      >
        <span className="build-sheet-grip" aria-hidden />
        <span>
          {is2DOpen
            ? `Viewing level ${viewingLevel}`
            : `${penModeLabel(penMode)}${activeSize ? ` · ${activeSize} hex` : ''} · Level ${viewingLevel}`}
        </span>
      </Button>
      <div id="build-picker-contents" className="build-picker-contents">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Build dock
        </h2>
        {!is2DOpen && (
          <>
            <PenModeControls />
            {penMode === OBJECTIVE_MARKER_PEN_MODE ? (
              <ObjectiveMarkerControls />
            ) : (
              <PieceSizeSelect />
            )}
            <div className="build-picker-rotation">
              <RotationSelect />
            </div>
          </>
        )}
        <ViewingLevelInput />
      </div>
    </section>
  )
}
