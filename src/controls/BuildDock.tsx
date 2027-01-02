import type { CameraControls } from '@react-three/drei'
import { createPortal } from 'react-dom'
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import {
  penModeLabel,
  pickerFamilyFor,
  pickerFamilyNames,
} from '../data/buildPickerFamilies'
import { getPieceIDForPenMode } from '../data/flatPieceSizes'
import { setPieceCategoryCycleOptions } from '../data/pieceCategoryCycle'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import { isPaintingPenMode, isPaintOn } from '../data/penMode'
import { TOUCH_FIRST_MEDIA_QUERY, useMediaQuery } from '../hooks/useMediaQuery'
import useBoundStore from '../store/store'
import { SELECT_PEN_MODE } from '../types'
import { ActiveStock } from './buildDock/ActiveStock'
import { DockAllPieces } from './buildDock/DockAllPieces'
import { DockFamilies } from './buildDock/DockFamilies'
import {
  countDockPieces,
  DockFewPieces,
  dockPieces,
  FEW_PIECES,
} from './buildDock/DockFewPieces'
import { DockLayoutSwitch } from './buildDock/DockLayoutSwitch'
import { DockMarksButton } from './buildDock/MarksIcon'
import { DockPanel } from './buildDock/DockPanel'
import { DockTools } from './buildDock/DockTools'
import { MAP_MARKS } from './buildDock/familyNames'
import { PHONE_DOCK_QUERY, PHONE_LANDSCAPE_QUERY } from './buildDock/layout'
import { PhonePieceRow } from './buildDock/PhonePieceRow'
import { useDockHint } from './buildDock/useDockHint'
import { useDockLayout } from './buildDock/useDockLayout'
import { useDockMemory } from './buildDock/useDockMemory'
import { useDockReturn } from './buildDock/useDockReturn'
import { useDockStock } from './buildDock/useDockStock'
import { LandscapeDock } from './landscape/LandscapeDock'
import { getStripState } from './landscape/landscapeState'
import { SelectionPicture } from './landscape/SelectionPicture'
import ObjectiveMarkerControls from './ObjectiveMarkerControls'
import { PhoneMarkerBar } from './PhoneMarkerBar'
import { PiecePicker } from './PiecePicker'
import { ResizeShiftDock } from './ResizeShiftDock'
import { SelectedPieceToolbox } from './SelectedPieceToolbox'
import { TouchBoxBar } from './TouchBoxBar'
import UndoRedoButtonGroup from './UndoRedoButtonGroup'
import { useBackButton } from '../hooks/useBackButton'
import type { useApplyHotkeys } from './useApplyHotkeys'
import { useDragProblem } from './useDragProblem'
import { useRecentPieces } from './useRecentPieces'
import ViewingLevelInput from './ViewingLevelInput'
import './buildDock/buildDock.css'
// After the dock's own, which it overrides.
import './landscape/landscape.css'

export function BuildDock({
  actions,
  cameraControlsRef,
  isResizing,
  setIsResizing,
  onResizeShiftMapLoad,
}: {
  cameraControlsRef: RefObject<CameraControls>
  actions: ReturnType<typeof useApplyHotkeys>
  isResizing: boolean
  setIsResizing: (value: boolean) => void
  onResizeShiftMapLoad: (frameMap?: boolean) => void
}) {
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const selectedObjectiveMarkerUID = useBoundStore(
    (s) => s.selectedObjectiveMarkerUID,
  )
  const objectiveMarkers = useBoundStore((s) => s.hexMap.objectiveMarkers)
  const penMode = useBoundStore((s) => s.penMode)
  const isPdfOpen = useBoundStore((s) => s.isPdfOpen)
  const isTouchBoxing = useBoundStore((s) => s.touchBox !== null)
  // The box is drawn on the 3D view, and goes when that view does.
  useEffect(() => {
    if (isPdfOpen || isResizing) useBoundStore.getState().setTouchBox(null)
  }, [isPdfOpen, isResizing])
  useEffect(() => () => useBoundStore.getState().setTouchBox(null), [])

  const phone = useMediaQuery(PHONE_DOCK_QUERY)
  const [markerEditorTargetUID, setMarkerEditorTargetUID] = useState<
    string | null | undefined
  >(undefined)
  const markerEditorOpen = markerEditorTargetUID !== undefined
  const editingMarker =
    markerEditorTargetUID === null
      ? undefined
      : objectiveMarkers?.find((marker) => marker.uid === markerEditorTargetUID)
  const markerEditorCanRender =
    markerEditorTargetUID === null ||
    (markerEditorTargetUID === selectedObjectiveMarkerUID &&
      editingMarker !== undefined)
  const closeMarkerEditor = useCallback(
    () => setMarkerEditorTargetUID(undefined),
    [],
  )
  useBackButton(markerEditorOpen, closeMarkerEditor)
  useEffect(() => {
    if (!markerEditorOpen) return
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      closeMarkerEditor()
    }
    window.addEventListener('keydown', onEscape, true)
    return () => window.removeEventListener('keydown', onEscape, true)
  }, [closeMarkerEditor, markerEditorOpen])
  useEffect(() => {
    if (
      markerEditorTargetUID !== undefined &&
      markerEditorTargetUID !== null &&
      (selectedObjectiveMarkerUID !== markerEditorTargetUID || !editingMarker)
    ) {
      closeMarkerEditor()
    }
  }, [
    closeMarkerEditor,
    editingMarker,
    markerEditorTargetUID,
    selectedObjectiveMarkerUID,
  ])
  useEffect(() => {
    if (!phone) closeMarkerEditor()
  }, [closeMarkerEditor, phone])
  const landscape = useMediaQuery(PHONE_LANDSCAPE_QUERY)
  const isMarker = penMode === OBJECTIVE_MARKER_PEN_MODE
  const isTouchFirst = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const isShowingToolbox =
    isTouchFirst &&
    (selectedPieceIDs.length > 0 || selectedObjectiveMarkerUID !== null)
  useEffect(() => {
    if (!isShowingToolbox) useBoundStore.getState().setIsPhoneMultiSelect(false)
  }, [isShowingToolbox])

  const last = useBoundStore((s) => s.lastPenMode)
  const size = useBoundStore((s) => s.lastPenSize)
  const activeID = isMarker ? penMode : getPieceIDForPenMode(last, size)
  const painting = isPaintingPenMode(penMode)
  const turning =
    useBoundStore((s) => !!s.dragPreview || !!s.objectiveMarkerDragPreview) &&
    isTouchFirst

  const stock = useDockStock()
  const hint = useDockHint(painting)
  const dock = useRef<HTMLElement>(null)
  useDockReturn(dock)

  const families = pickerFamilyNames.filter(
    (name) => stock.groupsForFamily(name).length > 0,
  )
  const [savedFamily, setFamily] = useDockMemory('dock-family', families[0])
  const rememberedFamily = savedFamily === 'Rocks' ? 'Outcrops' : savedFamily
  const openedFamily = families.includes(rememberedFamily)
    ? rememberedFamily
    : families[0]
  const [markGroup, setMarkGroup] = useState('')
  const [foldedValue, setFolded] = useDockMemory('dock-folded', '')
  // A tight set of terrain needs no families. On desktop, it needs no search or
  // folding either.
  const flat =
    families.some((name) => name !== MAP_MARKS) &&
    countDockPieces(stock) < FEW_PIECES
  const few = flat && !phone
  const { layout, setLayout, hasSwitch } = useDockLayout(stock.constrained)
  const showsAll = !phone && !few && layout !== 'categories'
  const phoneShowsAll = phone && !flat && layout !== 'categories'
  const [allMarksOpen, setAllMarksOpen] = useState(false)
  const family = showsAll ? (allMarksOpen ? MAP_MARKS : '') : openedFamily
  const dockGroups = stock.groupsForFamily(family ?? '')
  const shownMarkGroup =
    dockGroups.find((group) => group.heading === markGroup) ?? dockGroups[0]
  const cycleIDs =
    flat || phoneShowsAll || (showsAll && !allMarksOpen)
      ? dockPieces(stock)
      : family === MAP_MARKS
        ? (shownMarkGroup?.ids ?? [])
        : dockGroups.flatMap((group) => group.ids)
  const cycleOptions = cycleIDs.map((id) => ({
    id,
    enabled: stock.left(id) !== 0,
  }))
  useLayoutEffect(() => {
    setPieceCategoryCycleOptions(cycleOptions, family === MAP_MARKS)
  })
  const folded = !few && foldedValue === '1'
  // A marker is set up before it is placed, in Map marks.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the marker pen starts
  useEffect(() => {
    if (!isMarker) return
    setFamily(MAP_MARKS)
    setAllMarksOpen(true)
    setMarkGroup('Objective markers')
    setFolded('')
  }, [isMarker])

  const searchButton = useRef<HTMLButtonElement>(null)
  const [searchWanted, setSearchOpen] = useState(false)
  const searchOpen = searchWanted && !few
  const marksShown = allMarksOpen && !folded && !searchOpen
  const recent = useRecentPieces()
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('[role=dialog]'))
        return
      if (searchOpen) {
        setSearchOpen(false)
        searchButton.current?.focus()
      } else if (painting)
        useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [painting, searchOpen])

  const active = (
    <ActiveStock
      activeID={activeID}
      painting={painting}
      stock={stock}
      compact={phone}
      cameraControlsRef={cameraControlsRef}
    />
  )
  const level = (
    <div className="dock-level">
      <ViewingLevelInput actions={actions} />
    </div>
  )
  const toolbox = (
    <SelectedPieceToolbox
      onDone={() => useBoundStore.getState().setSelectedPieceIDs([])}
      cameraControlsRef={cameraControlsRef}
      phone={phone}
      onEditMarker={(uid) => setMarkerEditorTargetUID(uid)}
      moveCenter={landscape ? <SelectionPicture /> : undefined}
    />
  )
  const stripState = getStripState({
    dragging: turning,
    boxing: isTouchBoxing,
    resizing: isResizing,
    selected: isShowingToolbox,
    marker: isMarker,
  })
  const phoneRow = (
    <PhonePieceRow
      stock={stock}
      flat={flat}
      layout={layout}
      activeID={activeID}
      painting={painting}
    />
  )
  const showMarkerControls =
    isMarker && (phone || (!folded && !searchOpen && family === MAP_MARKS))

  return (
    <section
      ref={dock}
      aria-label="Build dock"
      data-return-zone={landscape ? 'start' : ''}
      data-layout={landscape ? 'landscape' : phone ? 'phone' : 'desktop'}
      data-folded={!phone && folded}
      data-state={landscape ? stripState : undefined}
      data-few={few}
      data-all={showsAll}
      className="pull-dock bg-card border-t"
    >
      {isResizing && (
        <ResizeShiftDock
          actions={actions}
          onClose={() => setIsResizing(false)}
          onMapLoad={onResizeShiftMapLoad}
          cameraControlsRef={cameraControlsRef}
        />
      )}
      {phone &&
        markerEditorOpen &&
        markerEditorCanRender &&
        createPortal(
          <div
            className="phone-marker-editor-panel"
            role="dialog"
            aria-label="Edit objective marker"
          >
            <ObjectiveMarkerControls
              marker={editingMarker}
              compact
              onDone={closeMarkerEditor}
            />
          </div>,
          document.body,
        )}
      {isShowingToolbox && !phone && (
        <div className="build-picker-contents">{toolbox}</div>
      )}
      {landscape ? (
        <LandscapeDock
          state={stripState}
          activeID={activeID}
          painting={painting}
          isMarker={isMarker}
          isShowingToolbox={isShowingToolbox}
          hint={hint}
          pieces={phoneRow}
          toolbox={toolbox}
          active={active}
          onEditMarker={() => setMarkerEditorTargetUID(null)}
        />
      ) : phone ? (
        <>
          {showMarkerControls && (
            <PhoneMarkerBar onEdit={() => setMarkerEditorTargetUID(null)} />
          )}
          {/* The toolbox stands where the dock is, at the dock's height, so
              the map doesn't move. The level control stays in its place. */}
          <div className="dock-phone" data-selected={isShowingToolbox}>
            <div className="dock-topbar">
              <DockTools activeID={activeID} painting={painting} />
              {level}
              {active}
            </div>
            {hint && !phoneShowsAll && (
              <div className="dock-hint" aria-live="polite">
                {hint}
              </div>
            )}
            {phoneRow}
            {isShowingToolbox && toolbox}
          </div>
        </>
      ) : (
        <>
          <div className="dock-topbar">
            <DockTools
              activeID={activeID}
              painting={painting}
              search={
                few
                  ? undefined
                  : {
                      open: searchOpen,
                      ref: searchButton,
                      hint: penModeLabel(isMarker ? penMode : last),
                      toggle: () => {
                        setSearchOpen(!searchOpen)
                        if (!searchOpen) setFolded('')
                      },
                    }
              }
            >
              <div className="dock-history">
                <UndoRedoButtonGroup compact />
              </div>
            </DockTools>
            {level}
          </div>
          {!few && hasSwitch && (
            <DockLayoutSwitch
              layout={layout}
              onChange={(next) => {
                setLayout(next)
                setAllMarksOpen(false)
                setSearchOpen(false)
                setFolded('')
              }}
              fold={
                showsAll
                  ? {
                      folded,
                      toggle: () => {
                        setSearchOpen(false)
                        setFolded(folded ? '' : '1')
                      },
                    }
                  : undefined
              }
            />
          )}
          {showsAll && (
            <DockMarksButton
              open={marksShown}
              onToggle={() => {
                setAllMarksOpen(!marksShown)
                if (!marksShown && !markGroup) setMarkGroup('Power glyphs')
                setSearchOpen(false)
                setFolded('')
              }}
            />
          )}
          {active}
          {!few && !showsAll && (
            <DockFamilies
              names={families}
              open={searchOpen ? '' : (family ?? '')}
              folded={folded}
              onOpen={(name) => {
                setFamily(name)
                setSearchOpen(false)
                setFolded('')
              }}
              onFold={() => {
                setSearchOpen(false)
                setFolded(folded ? '' : '1')
              }}
            />
          )}
          {!folded && (
            <div className="dock-panel">
              {few && family !== MAP_MARKS ? (
                <DockFewPieces
                  stock={stock}
                  activeID={activeID}
                  painting={painting}
                  onMarks={() => setFamily(MAP_MARKS)}
                />
              ) : searchOpen ? (
                <section aria-label="Piece picker">
                  {isMarker && <ObjectiveMarkerControls />}
                  <PiecePicker
                    choose={(mode) => {
                      const store = useBoundStore.getState()
                      const paint = isPaintOn(store)
                      store.togglePenMode(mode)
                      if (!paint && mode !== OBJECTIVE_MARKER_PEN_MODE)
                        store.togglePenMode(SELECT_PEN_MODE)
                      const picked = pickerFamilyFor.get(mode)
                      if (picked) setFamily(picked)
                      if (document.activeElement instanceof HTMLElement)
                        document.activeElement.blur()
                    }}
                    recent={recent}
                  />
                </section>
              ) : showsAll && !allMarksOpen ? (
                <DockAllPieces
                  stock={stock}
                  activeID={activeID}
                  painting={painting}
                  condensed={layout === 'condensed'}
                  hint={hint}
                />
              ) : (
                <DockPanel
                  family={family ?? ''}
                  stock={stock}
                  activeID={activeID}
                  painting={painting}
                  markGroup={markGroup}
                  onBack={
                    showsAll
                      ? () => setAllMarksOpen(false)
                      : few
                        ? () => setFamily(families[0])
                        : undefined
                  }
                  onMarkGroup={setMarkGroup}
                  settings={
                    showMarkerControls &&
                    markGroup === 'Objective markers' && (
                      <div className="dock-marker">
                        <ObjectiveMarkerControls />
                      </div>
                    )
                  }
                />
              )}
              {hint && !showsAll && (
                <div className="dock-hint" aria-live="polite">
                  {hint}
                </div>
              )}
            </div>
          )}
        </>
      )}
      {turning && !landscape && <DockTurnOverlay />}
      {isTouchBoxing && <TouchBoxBar />}
    </section>
  )
}

/** Covers the dock while a finger drags: says what is wrong, and what to do. */
function DockTurnOverlay() {
  const problem = useDragProblem()
  return (
    <div className="dock-turn-overlay absolute inset-0 bg-primary text-primary-foreground grid place-items-center font-bold">
      <span>
        {problem && (
          <span className="dock-turn-problem" data-kind={problem.kind}>
            {problem.text}
          </span>
        )}
        Tap to turn
        <small>Drop here to put it back</small>
      </span>
    </div>
  )
}
