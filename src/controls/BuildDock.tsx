import type { CameraControls } from '@react-three/drei'
import type { RefObject } from 'react'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import { Button } from '@/components/ui/button'
import { TouchHelp } from '@/components/ui/touch-help'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import useBoundStore from '../store/store'
import { TOUCH_FIRST_MEDIA_QUERY, useMediaQuery } from '../hooks/useMediaQuery'
import { MobileQuickActions } from './MobileQuickActions'
import { SelectedPieceToolbox } from './SelectedPieceToolbox'
import { PieceFootprintPreview } from './PieceFootprintPreview'
import { penModeLabel, pickerGlyphs } from '../data/buildPickerFamilies'
import { PICK_PEN_MODE, SELECT_PEN_MODE } from '../types'
import { getPieceIDForPenMode } from '../data/flatPieceSizes'
import { GiArrowCursor } from 'react-icons/gi'
import { MdColorize } from 'react-icons/md'
import { PiecePicker } from './PiecePicker'
import { useRecentPieces } from './useRecentPieces'
import { PiecePickerIcon } from './PiecePickerIcon'
import PieceSizeSelect from './PieceSizeSelect'
import RotationSelect from './RotationSelect'
import UndoRedoButtonGroup from './UndoRedoButtonGroup'
import ViewingLevelInput from './ViewingLevelInput'
import ObjectiveMarkerControls from './ObjectiveMarkerControls'
import { usePickerSwipe } from './usePickerSwipe'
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
  const compact = useMediaQuery('(width < 600px), (height <= 500px)')
  const isMarker = penMode === OBJECTIVE_MARKER_PEN_MODE
  const isTouchFirst = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const isShowingToolbox = isTouchFirst && selectedPieceIDs.length > 0
  const isPhoneMultiSelect = useBoundStore((s) => s.isPhoneMultiSelect)
  const [pickerOpen, setPickerOpen] = useState(false)
  const recent = useRecentPieces()
  const rememberedSizes = useRef(new Map<string, number>())
  const savedPhonePen = useRef<{
    mode: string
    size: number
    rotation: number
  } | null>(null)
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
    if (compact || mode === PICK_PEN_MODE) setPickerOpen(false)
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur()
  }
  const finishPhoneSelection = () => {
    const state = useBoundStore.getState()
    const saved = savedPhonePen.current
    state.setIsPhoneMultiSelect(false)
    state.setSelectedPieceIDs([])
    savedPhonePen.current = null
    setPickerOpen(false)
    if (!saved) return
    state.togglePenMode(saved.mode, {
      preferredSize: saved.size,
      preserveSelection: true,
    })
    state.togglePenModeRotation(saved.rotation)
  }
  const togglePhoneSelection = () => {
    if (isPhoneMultiSelect) {
      finishPhoneSelection()
      return
    }
    const state = useBoundStore.getState()
    const isInSelectMode = state.penMode === SELECT_PEN_MODE
    savedPhonePen.current = {
      mode: isInSelectMode ? state.lastPenMode : state.penMode,
      size: isInSelectMode ? state.lastPenSize : state.pieceSize,
      rotation: state.penModeRotation,
    }
    state.setIsPhoneMultiSelect(true)
    state.togglePenMode(SELECT_PEN_MODE, { preserveSelection: true })
    setPickerOpen(false)
  }
  const selectButton = (
    <Button
      variant="ghost"
      className="build-select-tool"
      aria-label="Select"
      title="Select pieces on the map"
      aria-pressed={
        isTouchFirst ? isPhoneMultiSelect : penMode === SELECT_PEN_MODE
      }
      onClick={() =>
        isTouchFirst ? togglePhoneSelection() : choose(SELECT_PEN_MODE)
      }
    >
      {isPhoneMultiSelect && selectedPieceIDs.length > 0 ? (
        <span aria-hidden="true">{selectedPieceIDs.length}</span>
      ) : (
        <GiArrowCursor />
      )}
    </Button>
  )
  const lastPenMode = useBoundStore((s) => s.lastPenMode)
  const displayMode =
    penMode === SELECT_PEN_MODE || penMode === PICK_PEN_MODE
      ? lastPenMode
      : penMode
  const pieceName = penModeLabel(displayMode)
  const [flight, setFlight] = useState<{
    x: number
    y: number
    dx: number
    dy: number
    inventoryID: string
    rotation: number
  } | null>(null)
  const dockRef = useRef<HTMLElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const swipe = usePickerSwipe(() => setPickerOpen(false))

  useEffect(() => {
    if (!pickerOpen || isShowingToolbox || is2DOpen) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (document.querySelector('[role="listbox"], [role="dialog"]')) return
      event.preventDefault()
      event.stopPropagation()
      setPickerOpen(false)
      triggerRef.current?.focus({ preventScroll: true })
    }
    window.addEventListener('keydown', closeOnEscape, true)
    return () => window.removeEventListener('keydown', closeOnEscape, true)
  }, [pickerOpen, isShowingToolbox, is2DOpen])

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

  return (
    <section
      aria-label="Build dock"
      tabIndex={-1}
      ref={dockRef}
      className="build-controls-container"
      data-piece-selected={isShowingToolbox}
      data-2d={is2DOpen}
    >
      {!is2DOpen && (
        <div className="build-dock-history p-2">
          <UndoRedoButtonGroup />
        </div>
      )}
      {is2DOpen && <MobileQuickActions actions={actions} />}
      <div className="build-picker-contents">
        {isShowingToolbox ? (
          <SelectedPieceToolbox
            onDone={finishPhoneSelection}
            selectButton={isTouchFirst ? selectButton : undefined}
          />
        ) : (
          <>
            {!is2DOpen && (
              <>
                {!isMarker && <PieceSizeSelect penMode={displayMode} />}
                <div className="build-piece-tools">
                  {selectButton}
                  <TouchHelp
                    label={pieceName}
                    text={pickerGlyphs.get(displayMode)?.description}
                  >
                    <Button
                      ref={triggerRef}
                      variant="outline"
                      className="build-current-piece w-full min-w-0 justify-start"
                      aria-label="Build picker"
                      aria-expanded={pickerOpen}
                      aria-controls={pickerOpen ? 'piece-picker' : undefined}
                      onClick={() => setPickerOpen((open) => !open)}
                    >
                      <PiecePickerIcon
                        id={getPieceIDForPenMode(
                          displayMode,
                          displayMode === penMode ? pieceSize : 0,
                        )}
                      />
                      <span className="truncate">{pieceName}</span>
                    </Button>
                  </TouchHelp>
                  {!compact && (
                    <Button
                      variant="ghost"
                      aria-label="Pick from map"
                      title="Click a piece to make it the pen mode (or middle-click one at any time)"
                      aria-pressed={penMode === PICK_PEN_MODE}
                      onClick={() => choose(PICK_PEN_MODE)}
                    >
                      <MdColorize />
                    </Button>
                  )}
                </div>
                {isMarker && !compact && <ObjectiveMarkerControls />}
                <RotationSelect
                  cameraControlsRef={cameraControlsRef}
                  compact={compact}
                />
              </>
            )}
          </>
        )}
        <ViewingLevelInput actions={actions} />
      </div>
      {pickerOpen && !isShowingToolbox && !is2DOpen && (
        <section
          id="piece-picker"
          aria-label="Piece picker"
          className="piece-picker-panel"
          {...(compact ? swipe : {})}
        >
          {compact && isMarker && (
            <div className="p-2">
              <ObjectiveMarkerControls />
            </div>
          )}
          <PiecePicker
            choose={choose}
            recent={recent}
            beforeSearch={
              compact && (
                <Button
                  variant="ghost"
                  className="min-h-11 shrink-0 px-2"
                  aria-pressed={penMode === PICK_PEN_MODE}
                  title="Tap a piece to make it the pen mode"
                  onClick={() => choose(PICK_PEN_MODE)}
                >
                  <MdColorize />
                  Pick from map
                </Button>
              )
            }
          />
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
