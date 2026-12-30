import type { CameraControls } from '@react-three/drei'
import { type RefObject, useRef, useMemo } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useHotkeys } from 'react-hotkeys-hook'
import type { Group, Object3DEventMap } from 'three'
import {
  getPieceSizeOptionsForPenMode,
  getNextPieceSizeOption,
  getPieceIDForPenMode,
  isObstacleVariantFamily,
} from '../data/flatPieceSizes'
import {
  getNextPieceInCategory,
  getPieceCategoryCycleOptions,
  getRememberedPieceCategorySize,
} from '../data/pieceCategoryCycle'
import { getInfiniteMapContentBounds } from '../data/infiniteMap'
import { getConvertTerrainAvailability } from './convertTerrainAvailability'
import { PEN_MODE_ACTION_TARGETS } from '../data/hotkeys'
import {
  getLaurAddonRotationChoices,
  turnLaurAddonAim,
} from '../data/laurAddonPlacement'
import { getBirdsEyeLevels } from '../data/birdsEyeLevelCommands'
import {
  OBJECTIVE_MARKER_PEN_MODE,
  getObjectiveMarkerHotkeyAction,
} from '../data/objectiveMarkers'
import {
  getRotationHotkeyTarget,
  isRotationHotkeyReady,
} from '../data/rotationHotkey'
import {
  isPaintingPenMode,
  isPaintOn,
  isPlacementPenMode,
} from '../data/penMode'
import { DIALOGS } from '../layout/dialogNames'
import useBoundStore, { type AppState } from '../store/store'
import { getOverlayPageLayers } from '../pdf-svg-shared/overlayStack'
import { PICK_PEN_MODE, Pieces, SELECT_PEN_MODE } from '../types'
import { zoomToMap } from '../utils/camera-utils'
import {
  getBoardHexesRectangularMapDimensions,
  getBoardPiecesMaxLevel,
  getCycleableLevels,
  getOverlayLevel,
} from '../utils/map-utils'
import {
  redoWithSelectionRestore,
  undoWithSelectionRestore,
} from '../utils/undoWithSelectionRestore'
import {
  hasDragRotationPress,
  rotateDragWithHotkey,
  setDragRotationHotkeyLabels,
} from '../world/drag/dragController'
import {
  doPenModeCounterRotation,
  doPenModeRotation,
} from './getPossibleRotationsForPenMode'
import { choosePiece } from './buildDock/choosePiece'
import { deleteSelectedPieces } from './deleteSelectedPieces'
import { flyToDock } from './flyToDock'
import { rotateSelectedPieces } from './rotateSelectedPieces'
import { promptToSaveSelection } from './SaveSelectionButton'
import { navigateBirdsEyeLevel } from './birdsEyeLevelCommands'

function scrollDockPieceIntoView(dock: HTMLElement, id: string) {
  window.requestAnimationFrame(() => {
    if (dock.dataset.folded === 'true') return
    const tile = [
      ...dock.querySelectorAll<HTMLButtonElement>('[data-stock]'),
    ].find((button) => button.dataset.stock === id)
    const scroller = tile?.closest<HTMLElement>('.dock-panel, .dock-few')
    if (!tile || !scroller) return

    const tileRect = tile.getBoundingClientRect()
    const scrollerRect = scroller.getBoundingClientRect()
    if (scroller.classList.contains('dock-few')) {
      if (tileRect.left < scrollerRect.left)
        scroller.scrollLeft -= scrollerRect.left - tileRect.left
      else if (tileRect.right > scrollerRect.right)
        scroller.scrollLeft += tileRect.right - scrollerRect.right
      return
    }
    if (tileRect.top < scrollerRect.top)
      scroller.scrollTop -= scrollerRect.top - tileRect.top
    else if (tileRect.bottom > scrollerRect.bottom)
      scroller.scrollTop += tileRect.bottom - scrollerRect.bottom
  })
}

export const STANDARD_PIECE_SIZE_HOTKEYS = {
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 7,
  '5': 24,
} as const

export const PIECE_SIZE_OVERFLOW_HOTKEYS = ['6', '7', '8', '9', '0'] as const

export const getPieceSizeForHotkey = (
  hotkey: string,
  flatPieceSizes: number[],
  isVariantFamily = false,
  currentSize = 0,
): number | null => {
  if (isVariantFamily) {
    if (flatPieceSizes.length > 5) {
      const direction = hotkey === '1' ? 1 : hotkey === 'shift+1' ? -1 : 0
      return direction
        ? getNextPieceSizeOption(currentSize, flatPieceSizes, direction)
        : null
    }
    const index = Number(hotkey) - 1
    return flatPieceSizes[index] ?? null
  }

  const standardSize =
    STANDARD_PIECE_SIZE_HOTKEYS[
      hotkey as keyof typeof STANDARD_PIECE_SIZE_HOTKEYS
    ]

  if (standardSize !== undefined) {
    return flatPieceSizes.includes(standardSize) ? standardSize : null
  }

  const overflowIndex = PIECE_SIZE_OVERFLOW_HOTKEYS.indexOf(
    hotkey as (typeof PIECE_SIZE_OVERFLOW_HOTKEYS)[number],
  )
  if (overflowIndex === -1) return null

  const specialSizes = [...new Set(flatPieceSizes)]
    .filter((size) => !STANDARD_PIECE_SIZES.has(size))
    .sort((a, b) => a - b)

  return specialSizes[overflowIndex] ?? null
}

export const getPieceSizeHotkeyMap = (
  flatPieceSizes: number[],
  isVariantFamily = false,
) => {
  const hotkeyMap = new Map<string, string>()
  if (isVariantFamily) {
    if (flatPieceSizes.length <= 5) {
      flatPieceSizes.forEach((size, index) => {
        hotkeyMap.set(String(size), String(index + 1))
      })
    }
    return hotkeyMap
  }

  const standardKeys = Object.entries(STANDARD_PIECE_SIZE_HOTKEYS)
  for (const [hotkey, size] of standardKeys) {
    if (flatPieceSizes.includes(size)) {
      hotkeyMap.set(String(size), hotkey)
    }
  }

  const specialSizes = [...new Set(flatPieceSizes)]
    .filter((size) => !STANDARD_PIECE_SIZES.has(size))
    .sort((a, b) => a - b)

  PIECE_SIZE_OVERFLOW_HOTKEYS.forEach((hotkey, index) => {
    const size = specialSizes[index]
    if (size !== undefined) {
      hotkeyMap.set(String(size), hotkey)
    }
  })

  return hotkeyMap
}

const STANDARD_PIECE_SIZES = new Set<number>([
  STANDARD_PIECE_SIZE_HOTKEYS['1'],
  STANDARD_PIECE_SIZE_HOTKEYS['2'],
  STANDARD_PIECE_SIZE_HOTKEYS['3'],
  STANDARD_PIECE_SIZE_HOTKEYS['4'],
  STANDARD_PIECE_SIZE_HOTKEYS['5'],
])

const RESIZE_SHIFT_SAFE_HOTKEYS = new Set([
  'incrementViewingLevel',
  'decrementViewingLevel',
  'handleToggleIsOrthoCam',
  'handleToggleIsCameraDisabled',
  'zoomToMap',
  'undoWorld',
  'redoWorld',
])

function getLevelLimits(state: AppState) {
  const { boardPieces, boardHexes, is2DOpen, isPdfOpen } = state
  const overlayLevel = getOverlayLevel(boardPieces, boardHexes)
  const overlayPageCount = getOverlayPageLayers(
    boardPieces,
    state.hexMap.objectiveMarkers,
  ).length
  const canViewLegend =
    is2DOpen &&
    !isPdfOpen &&
    state.isShowPdfPieceLegend &&
    boardPieces.length > 0
  const allowedMaxLevel = canViewLegend
    ? overlayLevel + overlayPageCount
    : state.is2DOverlayLevelEnabled && is2DOpen && !isPdfOpen
      ? overlayLevel + overlayPageCount - 1
      : getBoardPiecesMaxLevel(boardPieces, boardHexes)
  return { allowedMaxLevel, canViewLegend, overlayPageCount }
}

/** The viewing levels the level hotkeys step through. */
function getAllowedLevels(state: AppState) {
  const { allowedMaxLevel, canViewLegend, overlayPageCount } =
    getLevelLimits(state)
  return getCycleableLevels(
    state.boardPieces,
    state.boardHexes,
    canViewLegend,
    overlayPageCount,
  ).filter((level) => level <= allowedMaxLevel)
}

// Selectors run on every store change, hover included: recompute only when
// something the limits depend on changed.
function createLevelLimitsSelector() {
  let inputs: unknown[] = []
  let limits = { allowedMaxLevel: 0, birdsEyeMaximum: 0 }
  return (state: AppState) => {
    const next = [
      state.boardPieces,
      state.boardHexes,
      state.hexMap.objectiveMarkers,
      state.is2DOpen,
      state.isPdfOpen,
      state.isShowPdfPieceLegend,
      state.is2DOverlayLevelEnabled,
      state.cameraMode,
      state.viewingLevel,
    ]
    if (next.some((input, index) => input !== inputs[index])) {
      inputs = next
      const { allowedMaxLevel } = getLevelLimits(state)
      const isBirdsEye =
        state.cameraMode === 'birdsEye' && !state.is2DOpen && !state.isPdfOpen
      limits = {
        allowedMaxLevel,
        birdsEyeMaximum: isBirdsEye
          ? getBirdsEyeLevels(state, state.viewingLevel).maximum
          : allowedMaxLevel,
      }
    }
    return limits
  }
}

export const useApplyHotkeys = ({
  cameraControlsRef,
  mapGroupRef,
  hotkeyConfig,
  isResizing,
}: {
  cameraControlsRef: RefObject<CameraControls>
  mapGroupRef: RefObject<Group<Object3DEventMap>>
  hotkeyConfig: { [key: string]: string | undefined }
  isResizing: boolean
}) => {
  const lastNonDragRotationAt = useRef<number | null>(null)
  const penMode = useBoundStore((s) => s.penMode)
  const activeMode = useBoundStore((s) =>
    penMode === SELECT_PEN_MODE ? s.lastPenMode : penMode,
  )
  const activeSize = useBoundStore((s) =>
    penMode === SELECT_PEN_MODE ? s.lastPenSize : s.pieceSize,
  )
  const togglePenMode = (mode: string) => {
    const paint = isPaintOn(useBoundStore.getState())
    useBoundStore.getState().togglePenMode(mode)
    if (!paint && isPlacementPenMode(mode))
      useBoundStore.getState().togglePenMode(SELECT_PEN_MODE)
  }
  const toggleLastPenMode = useBoundStore((state) => state.toggleLastPenMode)
  const flatPieceSizes = getPieceSizeOptionsForPenMode(activeMode)
  const togglePieceSize = (size: number) => {
    const store = useBoundStore.getState()
    if (penMode !== SELECT_PEN_MODE) return store.togglePieceSize(size)
    store.togglePenMode(activeMode, {
      preferredSize: size,
      preserveSelection: true,
    })
    store.togglePenMode(SELECT_PEN_MODE)
  }
  const updateObjectiveMarkerDraft = useBoundStore(
    (s) => s.updateObjectiveMarkerDraft,
  )
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const toggleViewingLevel = useBoundStore((s) => s.toggleViewingLevel)
  const penModeRotation = useBoundStore((s) => s.penModeRotation)
  const togglePenModeRotation = useBoundStore((s) => s.togglePenModeRotation)
  const hoveredHex = useBoundStore((s) => s.hoveredHex)
  const laurAddonAim = useBoundStore((s) => s.laurAddonAim)
  const pieceSize = useBoundStore((s) => s.pieceSize)
  const isOrthoCam = useBoundStore((s) => s.isOrthoCam)
  const toggleIsOrthoCam = useBoundStore((s) => s.toggleIsOrthoCam)
  const isCameraDisabled = useBoundStore((s) => s.isCameraDisabled)
  const toggleIsCameraDisabled = useBoundStore((s) => s.toggleIsCameraDisabled)
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const toggleCurrentDialog = useBoundStore((s) => s.toggleCurrentDialog)
  const selectedObjectiveMarkerUID = useBoundStore(
    (s) => s.selectedObjectiveMarkerUID,
  )
  const updateObjectiveMarker = useBoundStore((s) => s.updateObjectiveMarker)
  const removeObjectiveMarker = useBoundStore((s) => s.removeObjectiveMarker)
  const isBirdsEye = useBoundStore(
    (s) => s.cameraMode === 'birdsEye' && !s.is2DOpen && !s.isPdfOpen,
  )
  const currentDialog = useBoundStore((s) => s.currentDialog)
  // Only the two limits this renders, so that a board change does not redraw
  // the whole app. The handlers read the board when they run.
  const { allowedMaxLevel, birdsEyeMaximum } = useBoundStore(
    useShallow(useMemo(createLevelLimitsSelector, [])),
  )
  const isSizes = flatPieceSizes?.length > 0
  const rotationHotkey = (action: string) =>
    Object.entries(hotkeyConfig).find(
      ([, assignedAction]) => assignedAction === action,
    )?.[0]
  setDragRotationHotkeyLabels({
    previous: rotationHotkey('cyclePrevPieceRotation')?.toUpperCase(),
    next: rotationHotkey('cycleNextPieceRotation')?.toUpperCase(),
  })

  const deleteSelectedPiece = () => {
    if (selectedObjectiveMarkerUID) {
      const marker = useBoundStore
        .getState()
        .hexMap.objectiveMarkers?.find(
          ({ uid }) => uid === selectedObjectiveMarkerUID,
        )
      if (marker)
        flyToDock([{ id: OBJECTIVE_MARKER_PEN_MODE, hex: marker.anchor }])
      removeObjectiveMarker(selectedObjectiveMarkerUID)
      return
    }
    if (selectedPieceIDs.length) deleteSelectedPieces()
  }
  const handleToggleIsOrthoCam = () => {
    if (useBoundStore.getState().cameraMode === 'birdsEye') return
    toggleIsOrthoCam(!isOrthoCam)
  }
  const handleToggleIsCameraDisabled = () => {
    toggleIsCameraDisabled(!isCameraDisabled)
  }
  const zoomToCurrentMap = () => {
    if (mapGroupRef.current) {
      const state = useBoundStore.getState()
      const { width, length } = getBoardHexesRectangularMapDimensions(
        state.boardHexes,
      )
      zoomToMap(
        mapGroupRef,
        cameraControlsRef,
        width,
        length,
        state.cameraMode === 'birdsEye',
        getInfiniteMapContentBounds(state.hexMap, state.boardPieces),
      )
    }
  }

  const incrementViewingLevel = () => {
    if (isBirdsEye) {
      navigateBirdsEyeLevel(1)
      return
    }
    const next = getAllowedLevels(useBoundStore.getState()).find(
      (level) => level > viewingLevel,
    )
    toggleViewingLevel(next ?? allowedMaxLevel)
  }
  const decrementViewingLevel = () => {
    if (isBirdsEye) {
      navigateBirdsEyeLevel(-1)
      return
    }
    const priorLevels = getAllowedLevels(useBoundStore.getState()).filter(
      (level) => level < viewingLevel,
    )
    toggleViewingLevel(
      priorLevels.length ? priorLevels[priorLevels.length - 1] : 0,
    )
  }
  const togglePieceSizeForHotkey = (hotkey: string) => {
    if (
      penMode === OBJECTIVE_MARKER_PEN_MODE &&
      (hotkey === '1' || hotkey === '2')
    ) {
      const action = getObjectiveMarkerHotkeyAction(hotkey as '1' | '2', true)
      if (action) updateObjectiveMarkerDraft(action.draftUpdates)
      return
    }
    if (!isSizes) return

    if (isObstacleVariantFamily(activeMode)) {
      if (flatPieceSizes.length > 5 && hotkey !== '1') return
    }

    const targetSize = getPieceSizeForHotkey(
      hotkey,
      flatPieceSizes,
      isObstacleVariantFamily(activeMode),
      activeSize,
    )
    if (targetSize === null) return

    togglePieceSize(targetSize)
  }
  const cyclePieceVariantBackward = () => {
    if (!isObstacleVariantFamily(activeMode) || flatPieceSizes.length <= 5) {
      return
    }
    const previousSize = getPieceSizeForHotkey(
      'shift+1',
      flatPieceSizes,
      true,
      activeSize,
    )
    if (previousSize !== null) togglePieceSize(previousSize)
  }

  const togglePieceSize1 = () => togglePieceSizeForHotkey('1')
  const togglePieceSize2 = () => togglePieceSizeForHotkey('2')
  const togglePieceSize3 = () => togglePieceSizeForHotkey('3')
  const togglePieceSize4 = () => togglePieceSizeForHotkey('4')
  const togglePieceSize5 = () => togglePieceSizeForHotkey('5')
  const togglePieceSize6 = () => togglePieceSizeForHotkey('6')
  const togglePieceSize7 = () => togglePieceSizeForHotkey('7')
  const undoWorld = undoWithSelectionRestore
  const redoWorld = redoWithSelectionRestore
  const rotatePenMode = (direction: 1 | -1) => {
    const pieceID = getPieceIDForPenMode(penMode, pieceSize)
    const activeAim =
      laurAddonAim?.pieceID === pieceID && laurAddonAim.hexID === hoveredHex?.id
        ? laurAddonAim
        : null
    if (activeAim) {
      useBoundStore
        .getState()
        .setLaurAddonAim(turnLaurAddonAim(activeAim, direction))
      return
    }
    const currentRotation = penModeRotation
    const state = useBoundStore.getState()
    const rotate =
      direction === 1 ? doPenModeRotation : doPenModeCounterRotation
    rotate(
      penMode,
      currentRotation,
      togglePenModeRotation,
      getLaurAddonRotationChoices(
        pieceID,
        hoveredHex,
        state.boardPieces,
        currentRotation,
      ),
    )
  }
  const rotatePiece = (direction: 1 | -1) => {
    const target = getRotationHotkeyTarget({
      isDragging: hasDragRotationPress(),
      selectedPieceCount: selectedPieceIDs.length,
      hasSelectedObjectiveMarker: Boolean(selectedObjectiveMarkerUID),
      penMode,
    })
    if (target === 'drag') {
      rotateDragWithHotkey(direction)
      return
    }
    const time = performance.now()
    if (!isRotationHotkeyReady(lastNonDragRotationAt.current, time)) return
    lastNonDragRotationAt.current = time
    if (target === 'selection') {
      rotateSelectedPieces(direction)
      return
    }
    if (target === 'objective-marker') {
      const marker = useBoundStore
        .getState()
        .hexMap.objectiveMarkers?.find(
          (item) => item.uid === selectedObjectiveMarkerUID,
        )
      if (marker) {
        updateObjectiveMarker(marker.uid, {
          rotation: ((marker.rotation + direction + 6) % 6) as
            | 0
            | 1
            | 2
            | 3
            | 4
            | 5,
        })
      }
      return
    }
    rotatePenMode(direction)
  }
  const cycleNextPieceRotation = () => {
    rotatePiece(1)
  }
  const cyclePrevPieceRotation = () => {
    rotatePiece(-1)
  }
  // Instead of one for select, and one for last, maybe combine them and cycle? Could also track
  // a history of pen modes, and cycle backwards.
  // Keeps its old action name, so that saved hotkeys still apply.
  const togglePenModeSelect = () => {
    const state = useBoundStore.getState()
    if (isPaintingPenMode(state.penMode)) togglePenMode(SELECT_PEN_MODE)
    else
      choosePiece(
        getPieceIDForPenMode(state.lastPenMode, state.lastPenSize),
        true,
      )
  }
  const togglePenModePick = () => togglePenMode(PICK_PEN_MODE)
  const togglePenModeLast = () => {
    const paint = isPaintOn(useBoundStore.getState())
    toggleLastPenMode()
    if (!paint) togglePenMode(SELECT_PEN_MODE)
  }
  const cyclePieceInCategory = (direction: 1 | -1) => {
    const state = useBoundStore.getState()
    if (state.currentDialog || document.querySelector('[role="dialog"]')) return
    const dock = document.querySelector<HTMLElement>(
      '[aria-label="Build dock"]',
    )
    if (!dock) return

    const { pieces, mapMarks } = getPieceCategoryCycleOptions()
    const activeID =
      state.penMode === OBJECTIVE_MARKER_PEN_MODE
        ? state.penMode
        : getPieceIDForPenMode(state.lastPenMode, state.lastPenSize)
    const nextID = getNextPieceInCategory(
      pieces,
      activeID,
      getRememberedPieceCategorySize(state.lastPenSize),
      mapMarks,
      direction,
    )
    if (!nextID) return
    choosePiece(nextID, isPaintOn(state), true)
    scrollDockPieceIntoView(dock, nextID)
  }
  const togglePenModePowerGlyph = () => togglePenMode(Pieces.glyphPower)
  const togglePenModeTreasureGlyph = () => togglePenMode(Pieces.glyphTreasure)
  const togglePenModeObjectiveMarker = () => applyObjectiveMarkerHotkey('m')
  const togglePenModeObjectiveMarkerWhite = () =>
    applyObjectiveMarkerHotkey('shift+m')
  const applyObjectiveMarkerHotkey = (hotkey: 'm' | 'shift+m') => {
    const action = getObjectiveMarkerHotkeyAction(hotkey, false)
    if (!action) return
    updateObjectiveMarkerDraft(action.draftUpdates)
    if (action.selectPen) togglePenMode(OBJECTIVE_MARKER_PEN_MODE)
  }
  const openConvertTerrainPicker = () => {
    const state = useBoundStore.getState()
    const availability = getConvertTerrainAvailability({
      boardPieces: state.boardPieces,
      selectedPieceIDs,
      setsUsed: state.hexMap.setsUsed,
      terrainConstraintSource: state.terrainConstraintSource,
      customConstraintInventory: state.customConstraintInventory,
      customConstraintInventoryFileName:
        state.customConstraintInventoryFileName,
      userPieceInventory: state.userPieceInventory,
      compact: false,
      includeVCContent: state.includeVCContent,
    })
    if (availability.isDisabled) return
    toggleCurrentDialog(DIALOGS.convertTerrain)
  }
  const openMapInventory = () => {
    toggleCurrentDialog(DIALOGS.viewMapInventory)
  }

  const penModeActionMap = Object.fromEntries(
    Object.entries(PEN_MODE_ACTION_TARGETS).map(([action, mode]) => [
      action,
      () => togglePenMode(mode),
    ]),
  )
  const actionMap: { [key: string]: () => void } = {
    ...penModeActionMap,
    deleteSelectedPiece: deleteSelectedPiece,

    incrementViewingLevel: incrementViewingLevel,
    decrementViewingLevel: decrementViewingLevel,

    handleToggleIsOrthoCam: handleToggleIsOrthoCam,
    handleToggleIsCameraDisabled: handleToggleIsCameraDisabled,
    zoomToMap: zoomToCurrentMap,

    togglePieceSize1: togglePieceSize1,
    togglePieceSize2: togglePieceSize2,
    togglePieceSize3: togglePieceSize3,
    togglePieceSize4: togglePieceSize4,
    togglePieceSize5: togglePieceSize5,
    togglePieceSize6: togglePieceSize6,
    togglePieceSize7: togglePieceSize7,
    cyclePieceVariantBackward: cyclePieceVariantBackward,

    cycleNextPieceRotation: cycleNextPieceRotation,
    cyclePrevPieceRotation: cyclePrevPieceRotation,

    undoWorld: undoWorld,
    redoWorld: redoWorld,
    saveSelection: promptToSaveSelection,
    openConvertTerrainPicker,
    openMapInventory,

    togglePenModeSelect: togglePenModeSelect,
    togglePenModePick: togglePenModePick,
    togglePenModeLast: togglePenModeLast,
    nextPieceInCategory: () => cyclePieceInCategory(1),
    previousPieceInCategory: () => cyclePieceInCategory(-1),
    togglePenModePowerGlyph: togglePenModePowerGlyph,
    togglePenModeTreasureGlyph: togglePenModeTreasureGlyph,
    togglePenModeObjectiveMarker: togglePenModeObjectiveMarker,
    togglePenModeObjectiveMarkerWhite: togglePenModeObjectiveMarkerWhite,
  }

  const activeHotkeys = Object.keys(hotkeyConfig).filter((key) => {
    const action = hotkeyConfig[key]
    return (
      action !== undefined &&
      actionMap[action] !== undefined &&
      (!isResizing || RESIZE_SHIFT_SAFE_HOTKEYS.has(action))
    )
  })
  useHotkeys(
    activeHotkeys,
    (_, hotkeysEvent) => {
      const action = hotkeyConfig[hotkeysEvent.hotkey]
      if (action) actionMap[action]?.()
    },
    {
      enabled: currentDialog !== DIALOGS.cropMapPortrait,
      enableOnFormTags: false,
      enableOnContentEditable: false,
    },
    [hotkeyConfig, actionMap],
  )

  return {
    incrementViewingLevel,
    decrementViewingLevel,
    cycleNextPieceRotation,
    birdsEyeMaxViewingLevel: birdsEyeMaximum,
    canIncrementViewingLevel: isBirdsEye
      ? viewingLevel < birdsEyeMaximum
      : viewingLevel < allowedMaxLevel,
    canDecrementViewingLevel: viewingLevel > 0,
    canRotatePiece:
      isPlacementPenMode(penMode) ||
      penMode === OBJECTIVE_MARKER_PEN_MODE ||
      selectedPieceIDs.length > 0 ||
      Boolean(selectedObjectiveMarkerUID),
  }
}
