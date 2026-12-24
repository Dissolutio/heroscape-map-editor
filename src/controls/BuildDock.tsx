import { TouchHelp } from '@/components/ui/touch-help'
import { usePickerSwipe } from './usePickerSwipe'
import { doubleTap, sample, type Tap } from '../data/buildGestures'
import { pullPiece } from '../world/drag/dragController'
import { piecesSoFar } from '../data/pieces'
import { isPickerModeAvailable } from './piecePickerOptions'
import {
  getEffectiveTerrainConstraintInventory,
  getAvailableLandPrefixesForInventory,
  hasActiveTerrainConstraints,
} from '../utils/terrain-constraints'
import {
  reconcileLaurLegacyToStackableUsage,
  countPiecesUsedOnMap,
} from '../inventory/laurInventoryReconcile'
import type { CameraControls } from '@react-three/drei'
import type { RefObject } from 'react'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import { Button } from '@/components/ui/button'
import { useEffect, useRef, useState } from 'react'
import useBoundStore from '../store/store'
import { TOUCH_FIRST_MEDIA_QUERY, useMediaQuery } from '../hooks/useMediaQuery'
import { MobileQuickActions } from './MobileQuickActions'
import { SelectedPieceToolbox } from './SelectedPieceToolbox'
import { PieceFootprintPreview } from './PieceFootprintPreview'
import {
  penModeLabel,
  pickerGlyphs,
  buildPickerGroups,
  pickerFamilyNames,
  pickerFamilyFor,
} from '../data/buildPickerFamilies'
import { PICK_PEN_MODE, Pieces, SELECT_PEN_MODE } from '../types'
import { getPieceIDForPenMode } from '../data/flatPieceSizes'
import { MdBrush, MdColorize, MdSearch } from 'react-icons/md'
import { PiecePicker } from './PiecePicker'
import { useRecentPieces } from './useRecentPieces'
import { PiecePickerIcon } from './PiecePickerIcon'
import { ActivePieceModel } from './ActivePieceModel'
import RotationSelect from './RotationSelect'
import UndoRedoButtonGroup from './UndoRedoButtonGroup'
import ViewingLevelInput from './ViewingLevelInput'
import ObjectiveMarkerControls from './ObjectiveMarkerControls'
import type { useApplyHotkeys } from './useApplyHotkeys'

const placementHintKey = 'dock-placement-hint-seen'
const paintHintKey = 'dock-paint-hint-seen'
const placementHint = 'Pull a piece onto the map'
const paintHint = 'Double-tap a piece to paint with it.'
const dockLabelOverrides: Record<string, string> = {
  [Pieces.snowTree10]: 'Snow Evergreen (10)',
  [Pieces.snowTree12]: 'Snow Evergreen (12)',
  [Pieces.marvelNoUpperBroken]: 'Warehouse: No Upper, No Wall',
  [Pieces.castleArchNoDoor]: 'Doorway (no door)',
}

function dockLabel(id: string) {
  return (
    dockLabelOverrides[id] ?? pickerGlyphs.get(id)?.name ?? penModeLabel(id)
  )
}

function hasSeenDockHint(key: string) {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}

function markDockHintSeen(key: string) {
  try {
    localStorage.setItem(key, '1')
  } catch {
    return
  }
}

function initialDockHint() {
  if (!hasSeenDockHint(placementHintKey)) return placementHint
  if (!hasSeenDockHint(paintHintKey)) return paintHint
  return null
}

export function BuildDock({
  actions,
  cameraControlsRef,
}: {
  cameraControlsRef: RefObject<CameraControls>
  actions: ReturnType<typeof useApplyHotkeys>
}) {
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const selectedObjectiveMarkerUID = useBoundStore(
    (s) => s.selectedObjectiveMarkerUID,
  )
  const penMode = useBoundStore((s) => s.penMode)
  const is2DOpen = useBoundStore((s) => s.is2DOpen)

  const compact = useMediaQuery('(width < 600px), (height <= 500px)')
  const isMarker = penMode === OBJECTIVE_MARKER_PEN_MODE
  const isTouchFirst = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const isShowingToolbox =
    isTouchFirst &&
    (selectedPieceIDs.length > 0 || selectedObjectiveMarkerUID !== null)
  useEffect(() => {
    if (!isShowingToolbox) useBoundStore.getState().setIsPhoneMultiSelect(false)
  }, [isShowingToolbox])
  const trigger = useRef<HTMLButtonElement>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const recent = useRecentPieces()
  const swipe = usePickerSwipe(() => setPickerOpen(false))

  const last = useBoundStore((s) => s.lastPenMode)
  const size = useBoundStore((s) => s.lastPenSize)
  const active = isMarker ? penMode : getPieceIDForPenMode(last, size)
  const painting = penMode !== SELECT_PEN_MODE && penMode !== PICK_PEN_MODE
  const draggingPiece = useBoundStore(
    (s) => !!s.dragPreview || !!s.objectiveMarkerDragPreview,
  )
  const turning = draggingPiece && isTouchFirst
  const setsUsed = useBoundStore((s) => s.hexMap.setsUsed)
  const terrainConstraintSource = useBoundStore(
    (s) => s.terrainConstraintSource,
  )
  const customConstraintInventory = useBoundStore(
    (s) => s.customConstraintInventory,
  )
  const customConstraintInventoryFileName = useBoundStore(
    (s) => s.customConstraintInventoryFileName,
  )
  const userPieceInventory = useBoundStore((s) => s.userPieceInventory)
  const includeVC = useBoundStore((s) => s.includeVCContent)
  const board = useBoundStore((s) => s.boardPieces)
  const markerCount = useBoundStore(
    (s) => s.hexMap.objectiveMarkers?.length ?? 0,
  )
  const pieceCount = board.length + markerCount
  const inventory = getEffectiveTerrainConstraintInventory({
    setsUsed,
    terrainConstraintSource,
    customConstraintInventory,
    userPieceInventory,
  })
  const constrained = hasActiveTerrainConstraints({
    setsUsed,
    terrainConstraintSource,
    customConstraintInventoryFileName,
  })
  const used = constrained
    ? reconcileLaurLegacyToStackableUsage({
        availableInventory: inventory,
        usedInventory: countPiecesUsedOnMap(board, setsUsed),
      }).reconciledUsedInventory
    : {}
  const land = getAvailableLandPrefixesForInventory(inventory)
  const [dockHint, setDockHint] = useState(initialDockHint)
  const pieceCountAtDragStart = useRef<number>()
  useEffect(() => {
    if (draggingPiece && pieceCountAtDragStart.current === undefined) {
      pieceCountAtDragStart.current = pieceCount
      return
    }
    if (draggingPiece || pieceCountAtDragStart.current === undefined) return
    const placed = pieceCount > pieceCountAtDragStart.current
    pieceCountAtDragStart.current = undefined
    if (!placed) return
    markDockHintSeen(placementHintKey)
    if (!hasSeenDockHint(paintHintKey)) {
      markDockHintSeen(paintHintKey)
      setDockHint(paintHint)
    } else {
      setDockHint(null)
    }
  }, [draggingPiece, pieceCount])
  useEffect(() => {
    if (painting && dockHint === paintHint) setDockHint(null)
  }, [dockHint, painting])
  const ids = [...new Set(buildPickerGroups.flatMap((g) => g.ids))].filter(
    (id) =>
      isPickerModeAvailable(id, {
        inventory,
        constrained,
        land,
        includeVC,
        current: '',
      }),
  )
  const [family, setFamily] = useState('')
  const [heading, setHeading] = useState('')
  const strip = useRef<HTMLDivElement>(null)
  const familyScrollLeft = useRef(0)
  const nestedScrollLeft = useRef(new Map<string, number>())
  function changeLocation(nextFamily: string, nextHeading = '') {
    const row = strip.current
    if (!row) {
      setFamily(nextFamily)
      setHeading(nextHeading)
      return
    }
    if (!family) familyScrollLeft.current = row.scrollLeft
    else if (!heading) nestedScrollLeft.current.set(family, row.scrollLeft)
    const targetSelector = nextHeading
      ? `[data-heading="${CSS.escape(nextHeading)}"]`
      : `[data-family="${CSS.escape(nextFamily || family)}"]`
    const button = row.querySelector<HTMLElement>(targetSelector)
    const x = button?.getBoundingClientRect().x ?? 0
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!reduced) {
      for (const child of row.querySelectorAll<HTMLElement>(
        '.stock-family, .stock-category',
      )) {
        if (!child.contains(button ?? null))
          child.animate([{ opacity: 1 }, { opacity: 0 }], {
            duration: 95,
            fill: 'forwards',
          })
      }
    }
    const update = () => {
      setFamily(nextFamily)
      setHeading(nextHeading)
      row.scrollLeft = !nextFamily
        ? familyScrollLeft.current
        : nextHeading
          ? 0
          : (nestedScrollLeft.current.get(nextFamily) ?? 0)
      if (!reduced && button)
        requestAnimationFrame(() => {
          const dx = x - button.getBoundingClientRect().x
          button.animate([{ translate: `${dx}px 0` }, { translate: '0 0' }], {
            duration: 205,
            easing: 'ease-out',
          })
        })
    }
    if (reduced || (!nextFamily && !family)) update()
    else window.setTimeout(update, 95)
  }
  const previous = useRef<Tap>()
  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || document.querySelector('[role=dialog]'))
        return
      if (pickerOpen) {
        setPickerOpen(false)
        trigger.current?.focus()
      } else if (painting)
        useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)
    }
    window.addEventListener('keydown', onEscape)
    return () => window.removeEventListener('keydown', onEscape)
  }, [painting, pickerOpen])
  const choose = (id: string, paint: boolean) => {
    const state = useBoundStore.getState()
    const piece = piecesSoFar[id]
    const mode = piece?.landPrefix ?? id
    state.togglePenMode(mode, {
      preferredSize: piece?.variantOrder ?? piece?.size,
    })
    if (!paint) useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)
    if (compact || !paint) setPickerOpen(false)
  }
  useEffect(() => {
    const back = (event: Event) => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const { x, y, id, index } = (event as CustomEvent).detail
      const target =
        document.querySelector<HTMLElement>(
          `[data-stock="${CSS.escape(id)}"]`,
        ) ??
        document.querySelector<HTMLElement>(
          `[data-family="${pickerFamilyFor.get(id)}"]`,
        ) ??
        strip.current
      if (!target) return
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      const rect = target.getBoundingClientRect()
      const ghost = document.createElement('div')
      ghost.className = 'return-piece'
      const icon = target.querySelector('svg')
      if (icon) ghost.append(icon.cloneNode(true))
      else ghost.textContent = penModeLabel(id)
      document.body.append(ghost)
      const endX = Math.min(
        innerWidth - 40,
        Math.max(40, rect.x + rect.width / 2),
      )
      const flight = ghost.animate(
        [
          { transform: `translate(${x + index * 12}px,${y}px)` },
          { transform: `translate(${endX}px,${rect.y + 30}px) scale(.45)` },
        ],
        { duration: 320, easing: 'ease-in', fill: 'forwards' },
      )
      flight.onfinish = () => {
        ghost.remove()
        target.animate([{ scale: 1 }, { scale: 1.16 }, { scale: 1 }], 220)
      }
    }
    window.addEventListener('dock-return', back)
    return () => window.removeEventListener('dock-return', back)
  }, [])
  function tile(id: string, top = false, label = dockLabel(id)) {
    const piece = piecesSoFar[id]
    const activeLabel = top && painting ? `Painting ${label}` : label
    const left =
      constrained && inventory[id] !== undefined
        ? Math.max(0, inventory[id] - (used[id] ?? 0))
        : undefined
    const disabled = left === 0 || !ids.includes(id)
    return (
      <Button
        key={id}
        variant="ghost"
        className="stock"
        data-stock={top ? undefined : id}
        disabled={disabled}
        aria-label={top ? `Active Piece ${activeLabel}` : label}
        title={`${label} · Double-tap to ${top && painting ? 'stop painting' : 'paint'}`}
        aria-pressed={active === id}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return
          const start = e.nativeEvent
          const button = e.currentTarget
          button.setPointerCapture(e.pointerId)
          const cleanup = () => {
            button.onpointermove = null
            button.onpointerup = null
            button.onpointercancel = null
          }
          button.onpointercancel = cleanup
          button.onpointermove = (event) => {
            if (event.pointerId !== start.pointerId) return
            const dx = Math.abs(event.clientX - start.clientX),
              dy = event.clientY - start.clientY
            if (Math.max(dx, Math.abs(dy)) < 8) return
            cleanup()
            previous.current = undefined
            if (
              !top &&
              dx > Math.abs(dy) &&
              start.pointerType === 'mouse' &&
              strip.current
            ) {
              const scroller = strip.current
              const offset = scroller.scrollLeft
              button.onpointermove = (move) => {
                scroller.scrollLeft = offset + start.clientX - move.clientX
              }
              button.onpointerup = cleanup
              button.onpointercancel = cleanup
              return
            }
            if (!piece || (!top && (dy > 0 || dx > Math.abs(dy)))) return
            choose(id, false)
            pullPiece(start, event, id)
          }
          button.onpointerup = () => {
            cleanup()
            const tap = { ...sample(start), id: top ? `active:${id}` : id }
            if (doubleTap(previous.current, tap)) {
              previous.current = undefined
              choose(id, !(painting && active === id))
            } else {
              previous.current = tap
              if (id !== active) choose(id, false)
            }
          }
        }}
        onClick={(e) => {
          if (e.detail === 0) choose(id, !(painting && active === id))
        }}
      >
        <ActivePieceModel id={top ? id : undefined}>
          {piece?.landPrefix ? (
            <PieceFootprintPreview inventoryID={id} rotation={0} />
          ) : (
            <PiecePickerIcon id={id} />
          )}
        </ActivePieceModel>
        <span>{activeLabel}</span>
        {left !== undefined && <b>{left}</b>}
      </Button>
    )
  }
  const visibleGroups = buildPickerGroups
    .filter((group) => !family || group.family === family)
    .map((group) => ({
      ...group,
      ids: group.ids.filter((id) => ids.includes(id)),
    }))
    .filter((group) => group.ids.length > 0)
  const groupsForFamily = (name: string) =>
    buildPickerGroups
      .filter((group) => group.family === name)
      .map((group) => ({
        ...group,
        ids: group.ids.filter((id) => ids.includes(id)),
      }))
      .filter((group) => group.ids.length > 0)
  const openFamily = (name: string) => {
    const groups = groupsForFamily(name)
    const categories = groups.filter((group) => group.heading)
    const onlyCategory = categories.length === 1 ? categories[0] : undefined
    changeLocation(
      name,
      onlyCategory && onlyCategory.ids.length > 1
        ? (onlyCategory.heading ?? '')
        : '',
    )
  }
  if (is2DOpen)
    return (
      <section
        aria-label="Build dock"
        className="build-controls-container"
        data-2d="true"
      >
        <MobileQuickActions actions={actions} />
        <div className="build-picker-contents">
          <ViewingLevelInput actions={actions} />
        </div>
      </section>
    )
  return (
    <section
      aria-label="Build dock"
      data-return-zone=""
      className="pull-dock bg-card border-t"
    >
      <div className="dock-topbar">
        <div className="dock-tools">
          {!compact && (
            <div className="dock-history">
              <UndoRedoButtonGroup />
            </div>
          )}
          <Button
            variant="ghost"
            aria-label="Paint"
            aria-pressed={painting}
            title={
              painting
                ? 'Stop painting with the Active Piece'
                : 'Paint with the Active Piece'
            }
            onClick={() => {
              if (painting)
                useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)
              else choose(active, true)
            }}
          >
            <MdBrush />
          </Button>
          <Button
            variant="ghost"
            aria-label="Pick from map"
            aria-pressed={penMode === PICK_PEN_MODE}
            onClick={() =>
              useBoundStore
                .getState()
                .togglePenMode(
                  penMode === PICK_PEN_MODE ? SELECT_PEN_MODE : PICK_PEN_MODE,
                )
            }
          >
            <MdColorize />
          </Button>
          {!compact && (
            <Button
              variant="ghost"
              ref={trigger}
              aria-label="Build picker"
              aria-expanded={pickerOpen}
              title="Search pieces"
              onClick={() => setPickerOpen(!pickerOpen)}
            >
              <MdSearch />
              <span className="sr-only">
                {penModeLabel(isMarker ? penMode : last)}
              </span>
            </Button>
          )}
        </div>
        <div
          className="active-stock"
          data-paint={painting}
          data-turning={draggingPiece}
        >
          {active && (
            <TouchHelp
              label={penModeLabel(active)}
              text={pickerGlyphs.get(active)?.description}
              className="active-stock-help"
            >
              {tile(active, true)}
            </TouchHelp>
          )}
          {painting && (
            <RotationSelect
              cameraControlsRef={cameraControlsRef}
              compact={compact}
            />
          )}
        </div>
        <div className="dock-level">
          <ViewingLevelInput actions={actions} />
        </div>
      </div>
      {dockHint && (
        <div className="dock-hint" aria-live="polite">
          {dockHint}
        </div>
      )}
      {isMarker && !pickerOpen && (
        <div className="absolute bottom-[calc(100%+64px)] bg-card">
          <ObjectiveMarkerControls />
        </div>
      )}
      {isShowingToolbox && (
        <div className="build-picker-contents">
          <SelectedPieceToolbox
            onDone={() => useBoundStore.getState().setSelectedPieceIDs([])}
            cameraControlsRef={cameraControlsRef}
          />
        </div>
      )}
      <div
        className="stock-row"
        ref={strip}
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX))
            e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        {!family &&
          pickerFamilyNames.map((f) => {
            const groups = groupsForFamily(f)
            if (!groups.length) return null
            return (
              <div key={f} className="stock-family">
                <Button
                  variant="ghost"
                  className="stock family"
                  data-family={f}
                  onClick={() => openFamily(f)}
                >
                  <PiecePickerIcon id="" family={f} />
                  {f}
                </Button>
              </div>
            )
          })}
        {family && (
          <>
            <Button
              variant="ghost"
              className="stock family"
              data-family={family}
              onClick={() =>
                heading ? changeLocation(family, '') : changeLocation('', '')
              }
            >
              <PiecePickerIcon id="" family={family} />‹ {heading || family}
            </Button>
            {!heading &&
              (visibleGroups.some((group) => group.heading)
                ? visibleGroups.map((group) =>
                    group.ids.length === 1 ? (
                      tile(group.ids[0], false, group.heading ?? group.ids[0])
                    ) : (
                      <Button
                        key={group.heading}
                        variant="ghost"
                        className="stock stock-category"
                        data-heading={group.heading}
                        onClick={() =>
                          changeLocation(family, group.heading ?? '')
                        }
                      >
                        <PiecePickerIcon id={group.ids[0]} family={family} />
                        <span>{group.heading}</span>
                      </Button>
                    ),
                  )
                : visibleGroups.flatMap((group) =>
                    group.ids.map((id) => tile(id)),
                  ))}
            {heading &&
              visibleGroups
                .find((group) => group.heading === heading)
                ?.ids.map((id) => tile(id))}
          </>
        )}
      </div>
      {turning && (
        <div className="dock-turn-overlay absolute inset-0 bg-primary text-primary-foreground grid place-items-center font-bold">
          <span>
            Tap to turn
            <small>Drop here to put it back</small>
          </span>
        </div>
      )}
      {pickerOpen && (
        <section
          aria-label="Piece picker"
          {...(compact ? swipe : {})}
          className="absolute bottom-[calc(100%+62px)] left-0 bg-card max-h-[60dvh] overflow-auto w-full max-w-md z-20"
        >
          {isMarker && <ObjectiveMarkerControls />}
          <PiecePicker
            beforeSearch={
              compact && (
                <Button
                  variant="ghost"
                  title="Tap a piece to make it the Active Piece"
                  onClick={() => {
                    useBoundStore.getState().togglePenMode(PICK_PEN_MODE)
                    setPickerOpen(false)
                  }}
                >
                  Pick from map
                </Button>
              )
            }
            choose={(mode) => {
              const store = useBoundStore.getState()
              store.togglePenMode(mode)
              if (mode !== OBJECTIVE_MARKER_PEN_MODE)
                store.togglePenMode(SELECT_PEN_MODE)
              if (compact) setPickerOpen(false)
              if (document.activeElement instanceof HTMLElement)
                document.activeElement.blur()
            }}
            recent={recent}
          />
        </section>
      )}
    </section>
  )
}
