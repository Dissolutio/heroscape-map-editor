import type { CameraControls } from '@react-three/drei'
import type { RefObject } from 'react'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import { Button } from '@/components/ui/button'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import useBoundStore from '../store/store'
import { TOUCH_FIRST_MEDIA_QUERY, useMediaQuery } from '../hooks/useMediaQuery'
import { MobileQuickActions } from './MobileQuickActions'
import { SelectedPieceToolbox } from './SelectedPieceToolbox'
import { PieceFootprintPreview } from './PieceFootprintPreview'
import { penModeLabel } from '../data/buildPickerFamilies'
import { PICK_PEN_MODE, SELECT_PEN_MODE } from '../types'
import { getPieceIDForPenMode } from '../data/flatPieceSizes'
import { MdMouse, MdColorize } from 'react-icons/md'
import { PiecePicker, useRecentPieces } from './PiecePicker'
import { PiecePickerIcon } from './PiecePickerIcon'
import PieceSizeSelect from './PieceSizeSelect'
import RotationSelect from './RotationSelect'
import UndoRedoButtonGroup from './UndoRedoButtonGroup'
import ViewingLevelInput from './ViewingLevelInput'
import ObjectiveMarkerControls from './ObjectiveMarkerControls'
import type { useApplyHotkeys } from './useApplyHotkeys'

export function BuildDock({
  actions,
  cameraControlsRef,
}: {
  cameraControlsRef: RefObject<CameraControls>
  actions: ReturnType<typeof useApplyHotkeys>
}) {
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const penMode = useBoundStore((s) => s.penMode)
  const is2DOpen = useBoundStore((s) => s.is2DOpen)
  const pieceSize = useBoundStore((s) => s.pieceSize)
  const markerSize = useBoundStore((s) => s.objectiveMarkerDraft.size)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const activeSize =
    penMode === OBJECTIVE_MARKER_PEN_MODE ? markerSize : pieceSize
  const isTouchFirst = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const isShowingToolbox = isTouchFirst && selectedPieceIDs.length > 0
  const [expanded, setExpanded] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)
  const recent = useRecentPieces()
  const rememberedSizes = useRef(new Map<string, number>())
  useEffect(() => {
    rememberedSizes.current.set(penMode, pieceSize)
  }, [penMode, pieceSize])
  const choose = (mode: string) => {
    const state = useBoundStore.getState()
    const preferredSize =
      mode === state.lastPenMode
        ? state.lastPenSize
        : rememberedSizes.current.get(mode)
    state.togglePenMode(mode, { preferredSize })
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur()
  }
  const pieceName =
    penMode === SELECT_PEN_MODE
      ? 'Select'
      : penMode === PICK_PEN_MODE
        ? 'Pick from map'
        : penModeLabel(penMode)
  const [flight, setFlight] = useState<{
    x: number
    y: number
    dx: number
    dy: number
    inventoryID: string
    rotation: number
  } | null>(null)
  const dockRef = useRef<HTMLElement>(null)
  const handleRef = useRef<HTMLButtonElement>(null)
  const gesture = useRef<{
    id: number
    x: number
    y: number
  } | null>(null)
  const cancelledPointer = useRef<number | null>(null)
  const suppressClick = useRef(false)

  useEffect(() => {
    const handlePiecePlaced = (event: Event) => {
      if (!isTouchFirst) return
      const { x, y, inventoryID, rotation } = (
        event as CustomEvent<{
          x: number
          y: number
          inventoryID: string
          rotation: number
        }>
      ).detail
      const bounds = dockRef.current?.getBoundingClientRect()
      if (!bounds) return
      setFlight({
        x: bounds.left + bounds.width / 2,
        y: bounds.top + bounds.height / 2,
        dx: x - (bounds.left + bounds.width / 2),
        dy: y - (bounds.top + bounds.height / 2),
        inventoryID,
        rotation,
      })
    }
    window.addEventListener('hexoscape:piece-placed', handlePiecePlaced)
    return () =>
      window.removeEventListener('hexoscape:piece-placed', handlePiecePlaced)
  }, [isTouchFirst])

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
      ref={dockRef}
      className="build-controls-container"
      data-expanded={expanded}
      data-piece-selected={isShowingToolbox}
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
      {!is2DOpen && (
        <div className="build-dock-history p-2">
          <UndoRedoButtonGroup />
        </div>
      )}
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
        {isShowingToolbox ? (
          <SelectedPieceToolbox
            onDone={() => {
              useBoundStore.getState().setSelectedPieceIDs([])
              setExpanded(true)
            }}
          />
        ) : !is2DOpen ? (
          <>
            <div className="build-piece-tools">
              <Button
                variant="ghost"
                aria-label="Select"
                aria-pressed={penMode === SELECT_PEN_MODE}
                onClick={() => choose(SELECT_PEN_MODE)}
              >
                <MdMouse />
              </Button>
              <Button
                variant="outline"
                className="build-current-piece min-w-0 justify-start"
                aria-label="Choose piece"
                aria-expanded={pickerOpen}
                aria-controls="piece-picker"
                onClick={() => setPickerOpen((open) => !open)}
              >
                <PiecePickerIcon
                  id={getPieceIDForPenMode(penMode, pieceSize)}
                />
                <span className="truncate">{pieceName}</span>
              </Button>
              <Button
                variant="ghost"
                aria-label="Pick from map"
                aria-pressed={penMode === PICK_PEN_MODE}
                onClick={() => {
                  choose(PICK_PEN_MODE)
                  setPickerOpen(false)
                }}
              >
                <MdColorize />
              </Button>
            </div>
            {penMode === OBJECTIVE_MARKER_PEN_MODE ? (
              <ObjectiveMarkerControls />
            ) : (
              <PieceSizeSelect />
            )}
            <div className="build-picker-rotation">
              <RotationSelect cameraControlsRef={cameraControlsRef} />
            </div>
          </>
        ) : null}
        {!isShowingToolbox && <ViewingLevelInput actions={actions} />}
      </div>
      {pickerOpen && !isShowingToolbox && !is2DOpen && (
        <section
          id="piece-picker"
          aria-label="Piece picker"
          className="piece-picker-panel"
        >
          <PiecePicker choose={choose} recent={recent} />
        </section>
      )}
      {flight && (
        <span
          aria-hidden="true"
          className="build-piece-flight"
          onAnimationEnd={() => setFlight(null)}
          style={
            {
              left: flight.x,
              top: flight.y,
              '--flight-x': `${flight.dx}px`,
              '--flight-y': `${flight.dy}px`,
            } as CSSProperties
          }
        >
          <PieceFootprintPreview
            inventoryID={flight.inventoryID}
            rotation={flight.rotation}
          />
        </span>
      )}
    </section>
  )
}
