import { isVCPieceID } from '../data/vcContent'
import { produce } from 'immer'
import { enqueueSnackbar } from 'notistack'
import type { StateCreator } from 'zustand'
import type { DragPreview } from '../data/dragMove'
import type { LaurAddonAim } from '../data/laurAddonPlacement'
import {
  getNewPieceSizeForPenMode,
  getPieceIDForPenMode,
} from '../data/flatPieceSizes'
import {
  getSymmetryGuideSettingsForMap,
  nearestAllowedSymmetryCenter,
  type SymmetryCenter,
  type SymmetryGuideSettings,
} from '../data/symmetryGuide'
import { rememberPieceCategorySize } from '../data/pieceCategoryCycle'
import { sanitizeCameraFov } from '../data/cameraLens'
import { getSeatedGroupUIDs } from '../data/seatedObstacles'
import { type LookSettings, sanitizeLookSettings } from '../data/lookSettings'
import { canSelectObjectiveMarker } from '../data/objectiveMarkerVisibility'
import { OBJECTIVE_MARKER_PEN_MODE } from '../data/objectiveMarkers'
import type {
  ObjectiveMarker,
  ObjectiveMarkerDraft,
} from '../data/objectiveMarkers'
import { isPaintingPenMode, isPlacementPenMode } from '../data/penMode'
import { piecesSoFar } from '../data/pieces'
import { sanitizeHotkeyOverrides, type HotkeyOverrides } from '../data/hotkeys'
import {
  type RotationPivot,
  createRotationPivot,
  getClosestOwnedPieceHex,
  isRotationPivotEnabled,
  shouldSetRotationPivotOnClick,
} from '../data/rotationPivot'
import {
  isGlyphBoardPiece,
  isStartZoneBoardPiece,
} from '../data/startZoneVisibility'
import { blankPieceInventory } from '../inventory/blankInventory'
import { DIALOGS } from '../layout/dialogNames'
import {
  type GraphicsTier,
  type CameraMode,
  type BirdsEyeLook,
  type Theme,
  type LightPosition,
  SETTINGS_DEFAULTS,
  loadCameraLockPreference,
  loadSettings,
  saveCameraLockPreference,
  saveCameraModePreference,
  resetGenericTerrainColorSettings,
  resetSettings as resetStoredSettings,
} from '../local-storage/settings'
import {
  finishPerformanceTiming,
  startPerformanceTiming,
} from '../performance/performanceTiming'
import {
  type BoardHex,
  type BoardPiece,
  PICK_PEN_MODE,
  PiecePrefixes,
  type PieceInventory,
  SELECT_PEN_MODE,
  type TerrainConstraintSource,
} from '../types'
import type { PictureCaptureOptions } from '../world/camera/pictureCaptureOptions'
import {
  getLastPointerWorldPoint,
  shouldTrackHoveredWorldPoint,
} from '../world/hoverWorldPoint'
import { isPointerReleaseMoved } from '../utils/pointerGesture'
import {
  type TextureLoadStatus,
  loadTerrainTextureArrays,
} from '../world/textures/terrainTextureArrays'
import type { AppState } from './store'
import { UNDO_LIMIT } from './undoLimit'

export type { LightPosition } from '../local-storage/settings'

export type UndoSelectionRestoreRecord = {
  pieceUIDs: string[]
  objectiveMarkerUID: string | null
  restoreObjectiveMarkerSelection?: boolean
  skipSelectionRestore?: boolean
}

export type TogglePenModeOptions = {
  preferredSize?: number
  preserveSelection?: boolean
  preservePieceCategorySize?: boolean
}

export const EMPTY_UNDO_SELECTION_RESTORE: UndoSelectionRestoreRecord = {
  pieceUIDs: [],
  objectiveMarkerUID: null,
}

export interface UISlice {
  symmetryGuide: SymmetryGuideSettings
  theme: Theme
  setTheme: (theme: Theme) => void
  graphicsTier: GraphicsTier
  setGraphicsTier: (tier: GraphicsTier) => Promise<void>
  effectiveGraphicsTier: GraphicsTier
  textureLoadStatus: TextureLoadStatus
  textureLoadProgress: { loaded: number; total: number }
  isShowStartZones: boolean
  toggleIsShowStartZones: (s: boolean) => void
  isShowGlyphs: boolean
  toggleIsShowGlyphs: (show: boolean) => void
  isBirdsEyeOnionSkin: boolean
  setBirdsEyeOnionSkin: (show: boolean) => void
  isShowObjectiveMarkers: boolean
  toggleIsShowObjectiveMarkers: (show: boolean) => void
  isObjectiveMarkerNumbersFaceCamera: boolean
  toggleIsObjectiveMarkerNumbersFaceCamera: (show: boolean) => void
  includeVCContent: boolean
  toggleIncludeVCContent: (include: boolean) => void
  isShowActionLog: boolean
  toggleIsShowActionLog: (show: boolean) => void
  isScrollWheelRotatesPieces: boolean
  toggleIsScrollWheelRotatesPieces: (enabled: boolean) => void
  isVibrationEnabled: boolean
  toggleIsVibrationEnabled: (enabled: boolean) => void
  isLeftHandedLayout: boolean
  toggleIsLeftHandedLayout: (enabled: boolean) => void
  setSymmetryGuide: (settings: SymmetryGuideSettings) => void
  isPickingSymmetryCenter: boolean
  symmetryGuidePreviewCenter: SymmetryCenter | null
  symmetryGuideCenterBeforePick: SymmetryCenter | null
  startSymmetryCenterPick: () => void
  finishSymmetryCenterPick: () => void
  cancelSymmetryCenterPick: () => void
  setSymmetryGuidePreviewCenter: (center: SymmetryCenter) => void
  setSymmetryGuideCenter: (
    center: SymmetryCenter,
    keepPicking?: boolean,
  ) => void
  hasDismissedScrollWheelRotationHint: boolean
  dismissScrollWheelRotationHint: () => void
  resetSettings: () => void
  resetLightPositions: () => void
  genericSolidCapColor: string
  genericSolidSideColor: string
  genericFluidCapColor: string
  genericFluidSideColor: string
  rememberedMapAuthor: string
  lookSettings: LookSettings
  setLookSettings: (settings: Partial<LookSettings>) => void
  hotkeyOverrides: HotkeyOverrides
  setHotkeyOverrides: (overrides: HotkeyOverrides) => void
  setGenericSolidCapColor: (color: string) => void
  setGenericSolidSideColor: (color: string) => void
  setGenericFluidCapColor: (color: string) => void
  setGenericFluidSideColor: (color: string) => void
  setRememberedMapAuthor: (name: string) => void
  resetGenericTerrainColors: () => void

  // unpersisted state below
  isMovePiecesEnabled: boolean
  setIsMovePiecesEnabled: (enabled: boolean) => void
  lastPenMode: string
  lastPenSize: number
  toggleLastPenMode: () => void
  prepareNewMapPenMode: () => void

  penMode: string
  pieceSize: number
  togglePenMode: (mode: string, options?: TogglePenModeOptions) => void
  resumePaintAfterPick: boolean
  penModeRotation: number
  togglePenModeRotation: (s: number) => void
  togglePieceSize: (s: number) => void
  flatPieceSizes: number[]
  currentDialog: string
  isLookSettingsDialogOpen: boolean
  setIsLookSettingsDialogOpen: (open: boolean) => void
  cropDialogReturnToEditMap: boolean
  toggleCurrentDialog: (s: string) => void
  openCropMapPortraitDialog: (returnToEditMap?: boolean) => void
  closeCropMapPortraitDialog: () => void
  toggleIsNewMapDialogOpen: (b: boolean) => void
  toggleIsEditMapDialogOpen: (b: boolean) => void
  /** Edit Map is to open with its terrain constraints open, too. */
  isOpeningTerrainConstraints: boolean
  openTerrainConstraints: () => void
  toggleIsPieceInventoryDialogOpen: (b: boolean) => void

  // WORLD STATE
  selectedPieceIDs: string[]
  isPhoneMultiSelect: boolean
  setIsPhoneMultiSelect: (enabled: boolean) => void
  /**
   * The box drawn with a finger to select pieces; null while it is off, and
   * `uids` is null until a box is drawn.
   */
  touchBox: {
    uids: readonly string[] | null
    /** The box takes pieces out of the selection instead of adding them. */
    isDeselect?: boolean
  } | null
  startTouchBox: () => void
  setTouchBox: (touchBox: UISlice['touchBox']) => void
  selectedObjectiveMarkerUID: string | null
  setSelectedObjectiveMarkerUID: (uid: string | null) => void
  hoveredObjectiveMarkerUID: string | null
  setHoveredObjectiveMarkerUID: (uid: string | null) => void
  pickObjectiveMarkerAsPen: (uid: string) => void
  objectiveMarkerDraft: ObjectiveMarkerDraft
  updateObjectiveMarkerDraft: (updates: Partial<ObjectiveMarkerDraft>) => void
  objectiveMarkerDragPreview: {
    marker: ObjectiveMarker
    status: 'ok' | 'conflict' | 'blocked'
    reason?: 'outOfBounds' | 'coordinateLimit' | 'unsupported' | 'overlap'
  } | null
  setObjectiveMarkerDragPreview: (
    preview: UISlice['objectiveMarkerDragPreview'],
  ) => void
  toggleSelectedPieceID: (
    id: string,
    multiSelect?: boolean,
    pointerPoint?: { x: number; z: number },
    clickedHex?: BoardHex,
  ) => void
  isTouchFirst: boolean
  setIsTouchFirst: (value: boolean) => void
  setSelectedPieceIDs: (ids: readonly string[]) => void
  rotationPivot: RotationPivot | null
  setRotationPivot: (pivot: RotationPivot | null) => void
  hoveredPieceID: string
  toggleHoveredPieceID: (id: string) => void
  hoveredHex: BoardHex | undefined
  toggleHoveredHex: (hex?: BoardHex) => void
  hoveredWorldPoint: { x: number; z: number } | undefined
  toggleHoveredWorldPoint: (point?: { x: number; z: number }) => void
  laurAddonAim: LaurAddonAim | null
  setLaurAddonAim: (aim: LaurAddonAim | null) => void
  viewingLevel: number
  toggleViewingLevel: (level: number) => void
  isPdfOpen: boolean
  toggleIsPdfOpen: (b: boolean) => void
  useHighQualityForPicture: boolean
  toggleUseHighQualityForPicture: (b: boolean) => void
  isLightsAndShadowsRender: boolean
  toggleIsLightsAndShadowsRender: (b: boolean) => void
  isShowLightControls: boolean
  toggleIsShowLightControls: (b: boolean) => void
  lightPositions: Record<string, LightPosition>
  updateLightPosition: (id: string, position: LightPosition) => void
  isDisplayCapHeights: boolean
  toggleIsDisplayCapHeights: (b: boolean) => void
  isShowGridLines: boolean
  toggleIsShowGridLines: (show: boolean) => void
  isTopOutlinedInterlockHexes: boolean
  toggleIsTopOutlinedInterlockHexes: (b: boolean) => void
  isFrameloopDemand: boolean
  toggleIsFrameloopDemand: (b: boolean) => void
  isTakingPicture: boolean
  toggleIsTakingPicture: (s: boolean) => void
  pictureCaptureOptions: PictureCaptureOptions | null
  setPictureCaptureOptions: (options: PictureCaptureOptions | null) => void
  isCameraDisabled: boolean
  toggleIsCameraDisabled: (b: boolean) => void
  cameraMode: CameraMode
  setCameraMode: (mode: CameraMode) => void
  birdsEyeLook: BirdsEyeLook
  isBirdsEyeLookExplicit: boolean
  setBirdsEyeLook: (look: BirdsEyeLook) => void
  isOrthoCam: boolean
  toggleIsOrthoCam: (b: boolean) => void
  cameraFov: number
  isAutomaticCameraFov: boolean
  setCameraFov: (fov: number) => void
  setAutomaticCameraFov: (automatic: boolean) => void
  resetCameraSettings: () => void
  currentCameraFov: number
  setCurrentCameraFov: (fov: number) => void
  userPieceInventory: PieceInventory
  updateUserPieceInventory: (n: PieceInventory) => void
  terrainConstraintSource: TerrainConstraintSource
  customConstraintInventory: PieceInventory
  customConstraintInventoryFileName: string
  updateTerrainConstraintSource: (source: TerrainConstraintSource) => void
  updateCustomConstraintInventory: (args: {
    inventory: PieceInventory
    fileName: string
  }) => void
  clearCustomConstraintInventory: () => void

  // OPERATION PREVIEW STATE
  piecePreviews: BoardPiece[] | null
  setPiecePreviews: (pieces: BoardPiece[] | null) => void

  // DRAG-TO-MOVE (transient: never saved, never in undo history)
  /** A selected piece is being dragged; the camera ignores the pointer. */
  isDraggingPiece: boolean
  dragPreview: DragPreview | null
  setDragState: (
    isDraggingPiece: boolean,
    dragPreview: DragPreview | null,
  ) => void

  // UNDO/REDO SELECTION RESTORATION
  pendingUndoSelectionRestore: UndoSelectionRestoreRecord | null
  pendingUndoSelectionRestoreStack: UndoSelectionRestoreRecord[]
  pushPendingUndoSelectionRestore: (
    record: string[] | UndoSelectionRestoreRecord,
  ) => void
  consumePendingUndoSelectionRestore: () => UndoSelectionRestoreRecord | null
  clearPendingUndoSelectionRestore: () => void
  pushUndoSelectionRestore: (record: UndoSelectionRestoreRecord) => void
  discardUndoSelectionRestoreAt: (index: number) => void
  popPendingUndoSelectionRestore: () => UndoSelectionRestoreRecord | null
  peekPendingUndoSelectionRestore: () => UndoSelectionRestoreRecord | null
  pushPendingUndoSelectionRestoreFromRedo: (
    record: UndoSelectionRestoreRecord,
  ) => void
  pendingRedoSelectionRestoreStack: UndoSelectionRestoreRecord[]
  pushPendingRedoSelectionRestore: (record: UndoSelectionRestoreRecord) => void
  popPendingRedoSelectionRestore: () => UndoSelectionRestoreRecord | null
  peekPendingRedoSelectionRestore: () => UndoSelectionRestoreRecord | null
  clearPendingRedoSelectionRestoreStack: () => void
  clearUndoSelectionRestoreHistory: () => void

  // PDF STATE
  isShowPDFInventory: boolean
  toggleIsShowPDFInventory: (b: boolean) => void
  isPdfColorBorders: boolean
  toggleIsPdfColorBorders: (b: boolean) => void
  isShowBirdsEyeColorBorders: boolean
  toggleIsShowBirdsEyeColorBorders: (b: boolean) => void
  isShowPdfOverlayLayer: boolean
  toggleIsShowPdfOverlayLayer: (b: boolean) => void
  isShowPdfOverlayOnPlacedLevel: boolean
  toggleIsShowPdfOverlayOnPlacedLevel: (b: boolean) => void
  isShowPdfGridLinesOverSublevels: boolean
  toggleIsShowPdfGridLinesOverSublevels: (b: boolean) => void
  isShowPdfLevelLogo: boolean
  toggleIsShowPdfLevelLogo: (b: boolean) => void
  isShowPdfTileLetters: boolean
  toggleIsShowPdfTileLetters: (b: boolean) => void
  isShowPdfBuriedMarks: boolean
  toggleIsShowPdfBuriedMarks: (b: boolean) => void
  isShowPdfPieceLegend: boolean
  toggleIsShowPdfPieceLegend: (b: boolean) => void
  isShowPdfLadderOverlay: boolean
  toggleIsShowPdfLadderOverlay: (b: boolean) => void
  pdfRenderFormat: 'coversheet' | 'shortHeader' | 'condensedCoversheet'
  setPdfRenderFormat: (
    format: 'coversheet' | 'shortHeader' | 'condensedCoversheet',
  ) => void
  // SVG STATE
  exportPaddingHexes: number
  setExportPaddingHexes: (padding: number) => void
  is2DOverlayLevelEnabled: boolean
  toggleIs2DOverlayLevelEnabled: (b: boolean) => void
  isShow2DExportLevelLogo: boolean
  toggleIsShow2DExportLevelLogo: (b: boolean) => void
  isShow2DExportLevelLogoLiveText: boolean
  toggleIsShow2DExportLevelLogoLiveText: (b: boolean) => void
  isShow2DExportTileLetters: boolean
  toggleIsShow2DExportTileLetters: (b: boolean) => void
  isShow2DExportBuriedMarks: boolean
  toggleIsShow2DExportBuriedMarks: (b: boolean) => void
  useLegacyStartZones: boolean
  toggleUseLegacyStartZones: (b: boolean) => void
  isOverlayPiecesFollowLand: boolean
  toggleIsOverlayPiecesFollowLand: (follow: boolean) => void
}

const initialPenMode = SELECT_PEN_MODE
let graphicsTierLoadGeneration = 0

const createUISlice: StateCreator<
  // https://immerjs.github.io/immer/#with-immer
  AppState,
  [],
  [],
  UISlice
> = (set, get) => ({
  ...loadSettings(),
  currentCameraFov: 45,
  isMovePiecesEnabled: true,
  setIsMovePiecesEnabled: (enabled) => set({ isMovePiecesEnabled: enabled }),
  setTheme: (theme) => set({ theme }),
  isPickingSymmetryCenter: false,
  symmetryGuidePreviewCenter: null,
  symmetryGuideCenterBeforePick: null,
  setSymmetryGuide: (symmetryGuide) =>
    set({
      symmetryGuide,
      isPickingSymmetryCenter: false,
      symmetryGuidePreviewCenter: null,
      symmetryGuideCenterBeforePick: null,
    }),
  startSymmetryCenterPick: () => {
    const state = get()
    const settings = getSymmetryGuideSettingsForMap(
      state.symmetryGuide,
      state.hexMap,
    )
    set({
      isPickingSymmetryCenter: true,
      symmetryGuidePreviewCenter: null,
      symmetryGuideCenterBeforePick: { ...settings.center },
    })
  },
  finishSymmetryCenterPick: () => {
    const state = get()
    get().setSymmetryGuideCenter(
      state.symmetryGuidePreviewCenter ??
        getSymmetryGuideSettingsForMap(state.symmetryGuide, state.hexMap)
          .center,
    )
  },
  cancelSymmetryCenterPick: () => {
    const state = get()
    const settings = getSymmetryGuideSettingsForMap(
      state.symmetryGuide,
      state.hexMap,
    )
    const center = state.symmetryGuideCenterBeforePick
    set({
      ...(center
        ? {
            symmetryGuide: {
              ...settings,
              center: nearestAllowedSymmetryCenter(center, settings.layout),
            },
          }
        : {}),
      isPickingSymmetryCenter: false,
      symmetryGuidePreviewCenter: null,
      symmetryGuideCenterBeforePick: null,
    })
  },
  setSymmetryGuidePreviewCenter: (center) => {
    const state = get()
    const settings = getSymmetryGuideSettingsForMap(
      state.symmetryGuide,
      state.hexMap,
    )
    const snapped = nearestAllowedSymmetryCenter(center, settings.layout)
    const current = state.symmetryGuidePreviewCenter ?? settings.center
    if (snapped.q === current.q && snapped.r === current.r) return
    set({ symmetryGuidePreviewCenter: snapped })
  },
  setSymmetryGuideCenter: (center, keepPicking = false) => {
    const state = get()
    const settings = getSymmetryGuideSettingsForMap(
      state.symmetryGuide,
      state.hexMap,
    )
    const snapped = nearestAllowedSymmetryCenter(center, settings.layout)
    if (snapped.q !== settings.center.q || snapped.r !== settings.center.r) {
      get().pushPendingUndoSelectionRestore({
        pieceUIDs: [],
        objectiveMarkerUID: null,
        skipSelectionRestore: true,
      })
    }
    set({
      symmetryGuide: {
        ...settings,
        center: snapped,
      },
      isPickingSymmetryCenter: keepPicking,
      symmetryGuidePreviewCenter: keepPicking ? snapped : null,
      symmetryGuideCenterBeforePick: keepPicking
        ? state.symmetryGuideCenterBeforePick
        : null,
    })
  },
  isLookSettingsDialogOpen: false,
  effectiveGraphicsTier: 'low',
  textureLoadStatus: 'idle',
  textureLoadProgress: { loaded: 0, total: 0 },
  setGraphicsTier: async (tier) => {
    const request = ++graphicsTierLoadGeneration
    set({
      graphicsTier: tier,
      effectiveGraphicsTier: 'low',
      textureLoadStatus: tier === 'low' ? 'idle' : 'loading',
      textureLoadProgress: { loaded: 0, total: 0 },
      ...(tier === 'high' ? { isLightsAndShadowsRender: true } : {}),
    })
    if (tier === 'low') return

    let result: Awaited<ReturnType<typeof loadTerrainTextureArrays>>
    try {
      result = await loadTerrainTextureArrays(tier, {
        onProgress: (loaded, total) => {
          if (request !== graphicsTierLoadGeneration) return
          set({ textureLoadProgress: { loaded, total } })
        },
      })
    } catch (error) {
      result = {
        error: error instanceof Error ? error : new Error(String(error)),
        status: 'error',
      }
    }

    let fellBackToMedium = false
    if (request !== graphicsTierLoadGeneration) return
    if (tier === 'high' && result.status === 'error') {
      try {
        result = await loadTerrainTextureArrays('medium', {
          onProgress: (loaded, total) => {
            if (request !== graphicsTierLoadGeneration) return
            set({ textureLoadProgress: { loaded, total } })
          },
        })
        fellBackToMedium = result.status === 'ready'
      } catch (error) {
        result = {
          error: error instanceof Error ? error : new Error(String(error)),
          status: 'error',
        }
      }
    }

    if (request !== graphicsTierLoadGeneration) return
    if (result.status === 'ready') {
      set({
        effectiveGraphicsTier: fellBackToMedium ? 'medium' : tier,
        textureLoadStatus: fellBackToMedium ? 'fallback' : 'ready',
        textureLoadProgress: {
          loaded: result.textures ? Object.keys(result.textures).length : 0,
          total: fellBackToMedium ? 2 : tier === 'medium' ? 2 : 7,
        },
      })
      return
    }

    set({
      effectiveGraphicsTier: 'low',
      textureLoadStatus: 'error',
    })
    enqueueSnackbar({
      message: `Could not load terrain textures: ${result.error.message}`,
      variant: 'error',
      preventDuplicate: true,
      key: 'terrain-texture-load-error',
    })
  },
  setRememberedMapAuthor: (name: string) => set({ rememberedMapAuthor: name }),
  isShowStartZones: true,
  isShowGlyphs: true,
  isBirdsEyeOnionSkin: false,
  setBirdsEyeOnionSkin: (show) => set({ isBirdsEyeOnionSkin: show }),
  isShowObjectiveMarkers: true,
  toggleIsObjectiveMarkerNumbersFaceCamera: (show) =>
    set({ isObjectiveMarkerNumbersFaceCamera: show }),
  // Turning VC off also drops a VC pen, so no VC piece stays offered.
  toggleIncludeVCContent: (include) =>
    set((state) =>
      include || !isVCPieceID(state.penMode)
        ? { includeVCContent: include }
        : { includeVCContent: include, penMode: SELECT_PEN_MODE },
    ),
  toggleIsShowObjectiveMarkers: (show) =>
    set(
      produce((s) => {
        s.isShowObjectiveMarkers = show
        if (!show) {
          s.selectedObjectiveMarkerUID = null
          s.hoveredObjectiveMarkerUID = null
          s.objectiveMarkerDragPreview = null
        }
      }),
    ),
  toggleIsShowActionLog: (show) => set({ isShowActionLog: show }),
  toggleIsScrollWheelRotatesPieces: (enabled) =>
    set({ isScrollWheelRotatesPieces: enabled }),
  toggleIsVibrationEnabled: (enabled) => set({ isVibrationEnabled: enabled }),
  toggleIsLeftHandedLayout: (enabled) => set({ isLeftHandedLayout: enabled }),
  dismissScrollWheelRotationHint: () =>
    set({ hasDismissedScrollWheelRotationHint: true }),
  selectedPieceIDs: [],
  isPhoneMultiSelect: false,
  setIsPhoneMultiSelect: (enabled) => set({ isPhoneMultiSelect: enabled }),
  touchBox: null,
  startTouchBox: () => {
    if (get().penMode !== SELECT_PEN_MODE) {
      get().togglePenMode(SELECT_PEN_MODE, { preserveSelection: true })
    }
    set({
      touchBox: { uids: null },
      hoveredPieceID: '',
      hoveredHex: undefined,
      hoveredWorldPoint: undefined,
    })
  },
  setTouchBox: (touchBox) => set({ touchBox }),
  selectedObjectiveMarkerUID: null,
  setSelectedObjectiveMarkerUID: (uid) => {
    if (isPointerReleaseMoved()) return
    const state = get()
    if (
      uid &&
      !canSelectObjectiveMarker(
        uid,
        state.hexMap.objectiveMarkers ?? [],
        state.isShowObjectiveMarkers,
      )
    ) {
      return
    }
    set({ selectedObjectiveMarkerUID: uid })
  },
  hoveredObjectiveMarkerUID: null,
  setHoveredObjectiveMarkerUID: (uid) => {
    const state = get()
    if (
      uid &&
      !canSelectObjectiveMarker(
        uid,
        state.hexMap.objectiveMarkers ?? [],
        state.isShowObjectiveMarkers,
      )
    ) {
      return
    }
    set({ hoveredObjectiveMarkerUID: uid })
  },
  pickObjectiveMarkerAsPen: (uid) => {
    const state = get()
    const marker = (state.hexMap.objectiveMarkers ?? []).find(
      (item) => item.uid === uid,
    )
    if (!marker) return

    state.togglePenMode(OBJECTIVE_MARKER_PEN_MODE, {
      preferredSize: marker.size,
      preserveSelection: true,
    })
    const updatedState = get()
    updatedState.updateObjectiveMarkerDraft({
      size: marker.size,
      style: marker.style,
      content: marker.content,
      name: marker.name,
      pickedNumberOnce:
        marker.content.kind === 'number' &&
        !updatedState.objectiveMarkerDraft.pinNumber,
    })
    get().togglePenModeRotation(marker.rotation)
  },
  objectiveMarkerDraft: {
    size: 1,
    style: 'black',
    content: { kind: 'number', value: 1 },
    name: undefined,
    pinNumber: false,
    pickedNumberOnce: false,
  },
  updateObjectiveMarkerDraft: (updates) =>
    set((state) =>
      produce(state, (draft) => {
        draft.objectiveMarkerDraft = {
          ...draft.objectiveMarkerDraft,
          ...updates,
        }
      }),
    ),
  objectiveMarkerDragPreview: null,
  setObjectiveMarkerDragPreview: (preview) =>
    set({ objectiveMarkerDragPreview: preview }),
  rotationPivot: null,
  isTouchFirst:
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse) and (hover: none)').matches,
  setIsTouchFirst: (value) =>
    set((state) => ({
      isTouchFirst: value,
      ...(value && !state.isTouchFirst ? { rotationPivot: null } : {}),
    })),
  toggleSelectedPieceID: (
    pieceID: string,
    multiSelect?: boolean,
    pointerPoint?: { x: number; z: number },
    clickedHex?: BoardHex,
  ) => {
    // Every piece model calls this on a click. Picture mode only moves the camera.
    if (get().isTakingPicture) return
    if (isPointerReleaseMoved()) return
    set(
      produce((state) => {
        const isPhoneMultiSelect =
          state.isPhoneMultiSelect && state.penMode === SELECT_PEN_MODE
        if (isPhoneMultiSelect && !pieceID) return
        state.selectedObjectiveMarkerUID = null
        if (isPhoneMultiSelect) multiSelect = true
        // in pick pen mode a click is an eyedropper, not a selection
        if (pieceID && state.penMode === PICK_PEN_MODE) {
          return
        }
        if (
          pieceID &&
          !state.isShowStartZones &&
          isStartZoneBoardPiece(
            state.boardPieces.find(
              (candidate: BoardPiece) => candidate.uid === pieceID,
            ),
          )
        ) {
          return
        }
        if (
          pieceID &&
          !state.isShowGlyphs &&
          isGlyphBoardPiece(
            state.boardPieces.find(
              (candidate: BoardPiece) => candidate.uid === pieceID,
            ),
          )
        ) {
          return
        }
        const hitHex =
          (pointerPoint
            ? getClosestOwnedPieceHex(state.boardHexes, pieceID, pointerPoint)
            : undefined) ??
          (clickedHex?.boardPieceUID === pieceID ? clickedHex : undefined)
        const canSetRotationPivot = isRotationPivotEnabled(state)
        if (
          canSetRotationPivot &&
          pieceID &&
          hitHex &&
          shouldSetRotationPivotOnClick(
            state.selectedPieceIDs,
            state.boardPieces,
            state.boardHexes,
            state.rotationPivot,
            hitHex,
            Boolean(multiSelect),
          )
        ) {
          const piece = state.boardPieces.find(
            (candidate: BoardPiece) => candidate.uid === pieceID,
          )
          const pivot = piece && createRotationPivot(piece, hitHex)
          if (pivot) {
            state.rotationPivot = pivot
            return
          }
        }

        const groupUIDs = pieceID
          ? getSeatedGroupUIDs(
              pieceID,
              state.boardHexes,
              state.boardPieces,
              state.hexMap.setsUsed,
            )
          : []
        const wasSelected = state.selectedPieceIDs.includes(pieceID)
        const wasGroupSelected = groupUIDs.every((uid) =>
          state.selectedPieceIDs.includes(uid),
        )
        state.rotationPivot = null
        if (!pieceID) {
          state.selectedPieceIDs = []
        } else if (multiSelect) {
          if (wasGroupSelected) {
            state.selectedPieceIDs = state.selectedPieceIDs.filter(
              (uid: string) => !groupUIDs.includes(uid),
            )
            for (const uid of groupUIDs) {
              if (state.hoveredPieceID === uid) state.hoveredPieceID = ''
            }
          } else {
            for (const uid of groupUIDs) {
              if (!state.selectedPieceIDs.includes(uid)) {
                state.selectedPieceIDs.push(uid)
              }
            }
          }
        } else {
          if (
            wasGroupSelected &&
            state.selectedPieceIDs.length === groupUIDs.length
          ) {
            state.selectedPieceIDs = []
          } else {
            state.selectedPieceIDs = groupUIDs
          }
        }

        if (
          canSetRotationPivot &&
          pieceID &&
          !wasSelected &&
          state.selectedPieceIDs.includes(pieceID) &&
          hitHex
        ) {
          const piece = state.boardPieces.find(
            (candidate: BoardPiece) => candidate.uid === pieceID,
          )
          const pivot = piece && createRotationPivot(piece, hitHex)
          if (pivot) state.rotationPivot = pivot
        }
        if (!canSetRotationPivot) state.rotationPivot = null
      }),
    )
  },
  setSelectedPieceIDs: (pieceIDs) => {
    const state = get()
    const boardPieceIDs = new Set(state.boardPieces.map((piece) => piece.uid))
    set(
      produce((s) => {
        s.selectedObjectiveMarkerUID = null
        s.selectedPieceIDs = [...new Set(pieceIDs)].filter((uid) =>
          boardPieceIDs.has(uid),
        )
        s.rotationPivot = null
      }),
    )
  },
  setRotationPivot: (pivot: RotationPivot | null) =>
    set(
      produce((state) => {
        state.rotationPivot = isRotationPivotEnabled(state) ? pivot : null
      }),
    ),
  hoveredPieceID: '',
  toggleHoveredPieceID: (pieceID: string) =>
    set(
      produce((state) => {
        if (
          pieceID &&
          !state.isShowGlyphs &&
          isGlyphBoardPiece(
            state.boardPieces.find(
              (piece: BoardPiece) => piece.uid === pieceID,
            ),
          )
        ) {
          return
        }
        state.hoveredPieceID = pieceID
      }),
    ),
  hoveredHex: undefined,
  toggleHoveredHex: (hex?: BoardHex) =>
    set(
      produce((state) => {
        state.hoveredHex = hex
        if (!hex) state.hoveredWorldPoint = undefined
        if (!hex) state.laurAddonAim = null
      }),
    ),
  hoveredWorldPoint: undefined,
  toggleHoveredWorldPoint: (point?: { x: number; z: number }) => {
    const startedAt = startPerformanceTiming()
    try {
      set(
        produce((state) => {
          if (
            state.hoveredWorldPoint?.x === point?.x &&
            state.hoveredWorldPoint?.z === point?.z
          ) {
            return
          }
          state.hoveredWorldPoint = point
        }),
      )
    } finally {
      finishPerformanceTiming('store.toggleHoveredWorldPoint', startedAt)
    }
  },
  laurAddonAim: null,
  setLaurAddonAim: (aim) =>
    set((state) => {
      const previous = state.laurAddonAim
      if (
        previous?.pieceID === aim?.pieceID &&
        previous?.hexID === aim?.hexID &&
        previous?.over === aim?.over &&
        previous?.rotation === aim?.rotation &&
        previous?.candidates.length === aim?.candidates.length &&
        previous?.candidates.every(
          (rotation, index) => rotation === aim?.candidates[index],
        )
      ) {
        return state
      }
      return { laurAddonAim: aim }
    }),
  penMode: initialPenMode,
  resumePaintAfterPick: false,
  toggleLastPenMode: () => {
    const { penMode, lastPenMode, pieceSize, lastPenSize } = get()
    if (penMode === lastPenMode && lastPenSize === pieceSize) return
    get().togglePenMode(lastPenMode, { preferredSize: lastPenSize })
  },
  togglePenMode: (mode: string, options?: TogglePenModeOptions) => {
    const current = get()
    const entersPlacementMode =
      !isPlacementPenMode(current.penMode) && isPlacementPenMode(mode)
    const selection =
      entersPlacementMode &&
      !options?.preserveSelection &&
      (current.selectedPieceIDs.length > 0 ||
        current.selectedObjectiveMarkerUID)
        ? {
            pieceUIDs: [...current.selectedPieceIDs],
            ...(current.selectedObjectiveMarkerUID
              ? { objectiveMarkerUID: current.selectedObjectiveMarkerUID }
              : {}),
          }
        : null
    const { newSize: calculatedSize, newSizes } = getNewPieceSizeForPenMode(
      mode,
      current.penMode,
      current.pieceSize,
    )
    const newSize =
      options?.preferredSize !== undefined &&
      newSizes.includes(options.preferredSize)
        ? options.preferredSize
        : calculatedSize
    if (isPlacementPenMode(mode) && !options?.preservePieceCategorySize)
      rememberPieceCategorySize(newSize)
    set(
      produce((state) => {
        const startsPlacement =
          !shouldTrackHoveredWorldPoint(state.penMode) &&
          shouldTrackHoveredWorldPoint(mode)
        if (mode !== SELECT_PEN_MODE) state.isPhoneMultiSelect = false
        state.touchBox = null
        state.laurAddonAim = null
        // when we switch terrains, we have different size options available and must update smartly
        // Keep the active painting mode and size available after a reload.
        if (isPlacementPenMode(mode)) {
          state.lastPenMode = mode
          state.lastPenSize = newSize
        }
        // Preserve the painting mode when switching to a non-painting mode.
        if (!isPlacementPenMode(mode) && isPlacementPenMode(state.penMode)) {
          state.lastPenMode = state.penMode
          state.lastPenSize = state.pieceSize
        }
        if (mode === PICK_PEN_MODE && state.penMode !== PICK_PEN_MODE) {
          state.resumePaintAfterPick = isPaintingPenMode(state.penMode)
        }
        // then update the pen mode/size and available sizes
        state.penMode = mode
        state.pieceSize = newSize
        state.flatPieceSizes = newSizes
        if (selection) {
          state.selectedPieceIDs = []
          state.selectedObjectiveMarkerUID = null
          state.rotationPivot = null
        }
        if (startsPlacement) {
          state.hoveredWorldPoint = getLastPointerWorldPoint()
        }
      }),
    )
    if (selection) {
      const pieceID = getPieceIDForPenMode(mode, newSize)
      const pieceName = piecesSoFar[pieceID]?.title ?? pieceID
      const selectedDescription =
        selection.pieceUIDs.length > 0
          ? `${selection.pieceUIDs.length} ${
              selection.pieceUIDs.length === 1 ? 'piece' : 'pieces'
            }${selection.objectiveMarkerUID ? ' and objective marker' : ''}`
          : 'objective marker'
      get().recordActionLog({
        type: 'deselect',
        selection,
        selectionLabel: selectedDescription,
        pieceName,
      })
    }
  },
  prepareNewMapPenMode: () => {
    get().togglePenMode(PiecePrefixes.grass, { preferredSize: 1 })
    get().syncTerrainConstraintPenMode()
    const { lastPenMode, lastPenSize } = get()
    get().togglePenMode(lastPenMode, { preferredSize: lastPenSize })
    // It's the Active Piece now, but painting starts with Paint only
    get().togglePenMode(SELECT_PEN_MODE)
  },
  flatPieceSizes: getNewPieceSizeForPenMode(initialPenMode, 'select', 0)
    .newSizes,
  pieceSize: 0,
  togglePieceSize: (n: number) => {
    if (isPlacementPenMode(get().penMode)) rememberPieceCategorySize(n)
    set(
      produce((s) => {
        const isPieceSizeFamily = Boolean(
          piecesSoFar[s.penMode]?.pieceSizeFamily,
        )
        if (isPieceSizeFamily) {
          s.penMode = getPieceIDForPenMode(s.penMode, n)
        }
        s.pieceSize = n
        if (isPlacementPenMode(s.penMode)) {
          if (isPieceSizeFamily) s.lastPenMode = s.penMode
          s.lastPenSize = n
        }
      }),
    )
  },
  penModeRotation: 0,
  togglePenModeRotation: (n: number | string) =>
    set(
      produce((s) => {
        s.penModeRotation = Number(n)
      }),
    ),
  piecePreviews: null,
  setPiecePreviews: (pieces: BoardPiece[] | null) =>
    set(
      produce((s) => {
        s.piecePreviews = pieces
      }),
    ),
  isDraggingPiece: false,
  dragPreview: null,
  setDragState: (isDraggingPiece, dragPreview) =>
    set({ isDraggingPiece, dragPreview }),
  pendingUndoSelectionRestore: null,
  pendingUndoSelectionRestoreStack: [],
  pushPendingUndoSelectionRestore: (record) => {
    if (get().pendingUndoSelectionRestore) return
    const normalized = Array.isArray(record)
      ? { pieceUIDs: [...record], objectiveMarkerUID: null }
      : {
          pieceUIDs: [...record.pieceUIDs],
          objectiveMarkerUID: record.objectiveMarkerUID,
          restoreObjectiveMarkerSelection:
            record.restoreObjectiveMarkerSelection,
          ...(record.skipSelectionRestore
            ? { skipSelectionRestore: true }
            : {}),
        }
    set({ pendingUndoSelectionRestore: normalized })
  },
  consumePendingUndoSelectionRestore: () => {
    const record = get().pendingUndoSelectionRestore
    if (record) set({ pendingUndoSelectionRestore: null })
    return record
  },
  clearPendingUndoSelectionRestore: () => {
    if (get().pendingUndoSelectionRestore) {
      set({ pendingUndoSelectionRestore: null })
    }
  },
  pushUndoSelectionRestore: (record) =>
    set(
      produce((s) => {
        s.pendingRedoSelectionRestoreStack = []
        s.pendingUndoSelectionRestoreStack.push({
          pieceUIDs: [...record.pieceUIDs],
          objectiveMarkerUID: record.objectiveMarkerUID,
          restoreObjectiveMarkerSelection:
            record.restoreObjectiveMarkerSelection,
          ...(record.skipSelectionRestore
            ? { skipSelectionRestore: true }
            : {}),
        })
        if (s.pendingUndoSelectionRestoreStack.length > UNDO_LIMIT) {
          s.pendingUndoSelectionRestoreStack.shift()
        }
      }),
    ),
  discardUndoSelectionRestoreAt: (index) =>
    set(
      produce((s) => {
        s.pendingUndoSelectionRestoreStack.splice(index, 1)
      }),
    ),
  popPendingUndoSelectionRestore: () => {
    let popped: UndoSelectionRestoreRecord | null = null
    set(
      produce((s) => {
        const stack = s.pendingUndoSelectionRestoreStack
        const record = stack[stack.length - 1]
        popped = record
          ? {
              pieceUIDs: [...record.pieceUIDs],
              objectiveMarkerUID: record.objectiveMarkerUID,
              restoreObjectiveMarkerSelection:
                record.restoreObjectiveMarkerSelection,
              ...(record.skipSelectionRestore
                ? { skipSelectionRestore: true }
                : {}),
            }
          : null
        if (stack.length) {
          stack.pop()
        }
      }),
    )
    return popped
  },
  peekPendingUndoSelectionRestore: () => {
    const stack = get().pendingUndoSelectionRestoreStack
    const record = stack[stack.length - 1]
    return record
      ? {
          pieceUIDs: [...record.pieceUIDs],
          objectiveMarkerUID: record.objectiveMarkerUID,
          restoreObjectiveMarkerSelection:
            record.restoreObjectiveMarkerSelection,
          ...(record.skipSelectionRestore
            ? { skipSelectionRestore: true }
            : {}),
        }
      : null
  },
  pushPendingUndoSelectionRestoreFromRedo: (record) =>
    get().pushUndoSelectionRestore(record),
  pendingRedoSelectionRestoreStack: [],
  pushPendingRedoSelectionRestore: (record) =>
    set(
      produce((s) => {
        s.pendingRedoSelectionRestoreStack.push({
          pieceUIDs: [...record.pieceUIDs],
          objectiveMarkerUID: record.objectiveMarkerUID,
          restoreObjectiveMarkerSelection:
            record.restoreObjectiveMarkerSelection,
          ...(record.skipSelectionRestore
            ? { skipSelectionRestore: true }
            : {}),
        })
        if (s.pendingRedoSelectionRestoreStack.length > UNDO_LIMIT) {
          s.pendingRedoSelectionRestoreStack.shift()
        }
      }),
    ),
  popPendingRedoSelectionRestore: () => {
    let popped: UndoSelectionRestoreRecord | null = null
    set(
      produce((s) => {
        const stack = s.pendingRedoSelectionRestoreStack
        const record = stack[stack.length - 1]
        popped = record
          ? {
              pieceUIDs: [...record.pieceUIDs],
              objectiveMarkerUID: record.objectiveMarkerUID,
              restoreObjectiveMarkerSelection:
                record.restoreObjectiveMarkerSelection,
              ...(record.skipSelectionRestore
                ? { skipSelectionRestore: true }
                : {}),
            }
          : null
        if (stack.length) {
          stack.pop()
        }
      }),
    )
    return popped
  },
  peekPendingRedoSelectionRestore: () => {
    const stack = get().pendingRedoSelectionRestoreStack
    const record = stack[stack.length - 1]
    return record
      ? {
          pieceUIDs: [...record.pieceUIDs],
          objectiveMarkerUID: record.objectiveMarkerUID,
          restoreObjectiveMarkerSelection:
            record.restoreObjectiveMarkerSelection,
          ...(record.skipSelectionRestore
            ? { skipSelectionRestore: true }
            : {}),
        }
      : null
  },
  clearPendingRedoSelectionRestoreStack: () =>
    set({ pendingRedoSelectionRestoreStack: [] }),
  clearUndoSelectionRestoreHistory: () =>
    set({
      pendingUndoSelectionRestore: null,
      pendingUndoSelectionRestoreStack: [],
      pendingRedoSelectionRestoreStack: [],
    }),
  toggleIsShowStartZones: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowStartZones = b
        if (!b) {
          const lastSelectedUID =
            s.selectedPieceIDs[s.selectedPieceIDs.length - 1]
          const pivotPiece = s.boardPieces.find(
            (piece: BoardPiece) => piece.uid === s.rotationPivot?.uid,
          )
          if (
            s.rotationPivot &&
            (s.rotationPivot.uid !== lastSelectedUID ||
              isStartZoneBoardPiece(pivotPiece))
          ) {
            s.rotationPivot = null
          }
          if (
            isStartZoneBoardPiece(
              s.boardPieces.find(
                (piece: BoardPiece) => piece.uid === s.hoveredPieceID,
              ),
            )
          ) {
            s.hoveredPieceID = ''
          }
        }
      }),
    ),
  toggleIsShowGlyphs: (show: boolean) =>
    set(
      produce((s) => {
        s.isShowGlyphs = show
        if (!show) {
          const lastSelectedUID =
            s.selectedPieceIDs[s.selectedPieceIDs.length - 1]
          const pivotPiece = s.boardPieces.find(
            (piece: BoardPiece) => piece.uid === s.rotationPivot?.uid,
          )
          if (
            s.rotationPivot &&
            (s.rotationPivot.uid !== lastSelectedUID ||
              isGlyphBoardPiece(pivotPiece))
          ) {
            s.rotationPivot = null
          }
          if (
            isGlyphBoardPiece(
              s.boardPieces.find(
                (piece: BoardPiece) => piece.uid === s.hoveredPieceID,
              ),
            )
          ) {
            s.hoveredPieceID = ''
            s.hoveredHex = undefined
            s.hoveredWorldPoint = undefined
          }
        }
      }),
    ),
  isTakingPicture: false,
  toggleIsTakingPicture: (b: boolean) =>
    set(
      produce((s) => {
        s.isTakingPicture = b
      }),
    ),
  pictureCaptureOptions: null,
  setPictureCaptureOptions: (options) =>
    set({ pictureCaptureOptions: options }),
  isCameraDisabled: loadCameraLockPreference(),
  setCameraMode: (cameraMode) => {
    const saved = saveCameraModePreference(cameraMode)
    if (!saved.ok) {
      enqueueSnackbar({
        message: 'Your camera preference could not be saved locally.',
        variant: 'warning',
        preventDuplicate: true,
        key: 'settings-storage-error',
      })
    }
    set(() => ({
      cameraMode,
      isPdfOpen: false,
      ...(cameraMode === 'birdsEye'
        ? {
            rotationPivot: null,
            // An empty map is at level 0 in 3D, where nothing can be placed in 2D
            viewingLevel: Math.max(1, get().viewingLevel),
          }
        : {}),
    }))
  },
  setBirdsEyeLook: (birdsEyeLook) =>
    set({ birdsEyeLook, isBirdsEyeLookExplicit: true }),
  toggleIsCameraDisabled: (b: boolean) => {
    const saved = saveCameraLockPreference(b)
    if (!saved.ok) {
      enqueueSnackbar({
        message: 'Your camera lock preference could not be saved locally.',
        variant: 'warning',
        preventDuplicate: true,
        key: 'camera-lock-storage-error',
      })
    }
    set(
      produce((s) => {
        s.isCameraDisabled = b
      }),
    )
  },
  toggleIsOrthoCam: (b: boolean) =>
    set(
      produce((s) => {
        s.isOrthoCam = b
      }),
    ),
  setCameraFov: (fov) => {
    const cameraFov = sanitizeCameraFov(fov)
    set({ cameraFov, isAutomaticCameraFov: false, currentCameraFov: cameraFov })
  },
  // Off keeps the lens in use, so the view doesn't jump
  setAutomaticCameraFov: (automatic) =>
    set((state) => ({
      isAutomaticCameraFov: automatic,
      cameraFov: automatic
        ? state.cameraFov
        : sanitizeCameraFov(Math.round(state.currentCameraFov)),
    })),
  resetCameraSettings: () =>
    set({
      isOrthoCam: SETTINGS_DEFAULTS.isOrthoCam,
      isAutomaticCameraFov: SETTINGS_DEFAULTS.isAutomaticCameraFov,
      cameraFov: SETTINGS_DEFAULTS.cameraFov,
    }),
  setCurrentCameraFov: (fov) =>
    set((state) =>
      state.currentCameraFov === fov ? state : { currentCameraFov: fov },
    ),
  toggleIsShowPDFInventory: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowPDFInventory = b
      }),
    ),
  toggleIsPdfColorBorders: (b: boolean) =>
    set(
      produce((s) => {
        s.isPdfColorBorders = b
      }),
    ),
  toggleIsShowBirdsEyeColorBorders: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowBirdsEyeColorBorders = b
      }),
    ),
  toggleIsShowPdfOverlayLayer: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowPdfOverlayLayer = b
        // Prevent impossible state where overlay content would be hidden everywhere.
        if (!b && !s.isShowPdfOverlayOnPlacedLevel) {
          s.isShowPdfOverlayOnPlacedLevel = true
        }
      }),
    ),
  toggleIsShowPdfOverlayOnPlacedLevel: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowPdfOverlayOnPlacedLevel = b
        // Prevent impossible state where overlay content would be hidden everywhere.
        if (!b && !s.isShowPdfOverlayLayer) {
          s.isShowPdfOverlayLayer = true
        }
      }),
    ),
  toggleIsShowPdfGridLinesOverSublevels: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowPdfGridLinesOverSublevels = b
      }),
    ),
  toggleIsShowPdfLevelLogo: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowPdfLevelLogo = b
      }),
    ),
  toggleIsShowPdfTileLetters: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowPdfTileLetters = b
      }),
    ),
  toggleIsShowPdfBuriedMarks: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowPdfBuriedMarks = b
      }),
    ),
  toggleIsShowPdfPieceLegend: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowPdfPieceLegend = b
      }),
    ),
  toggleIsShowPdfLadderOverlay: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowPdfLadderOverlay = b
      }),
    ),
  setPdfRenderFormat: (
    format: 'coversheet' | 'shortHeader' | 'condensedCoversheet',
  ) =>
    set(
      produce((s) => {
        s.pdfRenderFormat = format
      }),
    ),
  setExportPaddingHexes: (padding) => {
    if (Number.isInteger(padding) && padding >= 0 && padding <= 3) {
      set({ exportPaddingHexes: padding })
    }
  },
  toggleIs2DOverlayLevelEnabled: (b: boolean) =>
    set(
      produce((s) => {
        s.is2DOverlayLevelEnabled = b
      }),
    ),
  toggleIsShow2DExportLevelLogo: (b: boolean) =>
    set(
      produce((s) => {
        s.isShow2DExportLevelLogo = b
      }),
    ),
  toggleIsShow2DExportLevelLogoLiveText: (b: boolean) =>
    set(
      produce((s) => {
        s.isShow2DExportLevelLogoLiveText = b
      }),
    ),
  toggleIsShow2DExportTileLetters: (b: boolean) =>
    set(
      produce((s) => {
        s.isShow2DExportTileLetters = b
      }),
    ),
  toggleIsShow2DExportBuriedMarks: (b: boolean) =>
    set(
      produce((s) => {
        s.isShow2DExportBuriedMarks = b
      }),
    ),
  toggleUseLegacyStartZones: (b: boolean) =>
    set(
      produce((s) => {
        s.useLegacyStartZones = b
      }),
    ),
  toggleIsOverlayPiecesFollowLand: (follow) => {
    set({ isOverlayPiecesFollowLand: follow })
    get().recomputeConflicts()
  },
  currentDialog: '',
  cropDialogReturnToEditMap: false,
  toggleIsNewMapDialogOpen: (b: boolean) =>
    set(
      produce((s) => {
        s.currentDialog = b ? DIALOGS.newMap : ''
      }),
    ),
  toggleIsEditMapDialogOpen: (b: boolean) =>
    set(
      produce((s) => {
        s.currentDialog = b ? DIALOGS.editMap : ''
        s.isOpeningTerrainConstraints = false
      }),
    ),
  isOpeningTerrainConstraints: false,
  openTerrainConstraints: () =>
    set({ currentDialog: DIALOGS.editMap, isOpeningTerrainConstraints: true }),
  toggleIsPieceInventoryDialogOpen: (b: boolean) =>
    set(
      produce((s) => {
        s.currentDialog = b ? DIALOGS.editPersonalInventory : ''
      }),
    ),
  toggleCurrentDialog: (dialogName: string) =>
    set(
      produce((s) => {
        s.currentDialog = dialogName ?? ''
      }),
    ),
  openCropMapPortraitDialog: (returnToEditMap = false) =>
    set(
      produce((s) => {
        s.currentDialog = DIALOGS.cropMapPortrait
        s.cropDialogReturnToEditMap = returnToEditMap
      }),
    ),
  closeCropMapPortraitDialog: () =>
    set(
      produce((s) => {
        s.currentDialog = s.cropDialogReturnToEditMap ? DIALOGS.editMap : ''
        s.cropDialogReturnToEditMap = false
      }),
    ),
  viewingLevel: 0,
  toggleViewingLevel: (level: number) =>
    set(
      produce((s) => {
        s.viewingLevel = level
        if (s.cameraMode === 'birdsEye') {
          s.hoveredPieceID = ''
          s.hoveredObjectiveMarkerUID = null
        }
      }),
    ),
  toggleIsShowLightControls: (b: boolean) =>
    set(
      produce((s) => {
        s.isShowLightControls = b
      }),
    ),
  updateLightPosition: (id, position) =>
    set(
      produce((s) => {
        s.lightPositions[id] = position
      }),
    ),
  toggleIsLightsAndShadowsRender: (b: boolean) =>
    set(
      produce((s) => {
        s.isLightsAndShadowsRender = b
      }),
    ),
  isPdfOpen: false,
  toggleIsPdfOpen: (b: boolean) =>
    set(
      produce((s) => {
        s.isPdfOpen = b
      }),
    ),
  toggleUseHighQualityForPicture: (b: boolean) =>
    set(
      produce((s) => {
        s.useHighQualityForPicture = b
      }),
    ),
  toggleIsDisplayCapHeights: (b: boolean) =>
    set(
      produce((s) => {
        s.isDisplayCapHeights = b
      }),
    ),
  toggleIsShowGridLines: (show) => set({ isShowGridLines: show }),
  toggleIsTopOutlinedInterlockHexes: (b: boolean) =>
    set(
      produce((s) => {
        s.isTopOutlinedInterlockHexes = b
      }),
    ),
  isFrameloopDemand: false, // app seems to lockup on stale window regardless
  toggleIsFrameloopDemand: (b: boolean) =>
    set(
      produce((s) => {
        s.isFrameloopDemand = b
      }),
    ),
  userPieceInventory: blankPieceInventory,
  updateUserPieceInventory: (n: PieceInventory) =>
    set(
      produce((s) => {
        s.userPieceInventory = n
      }),
    ),
  updateTerrainConstraintSource: (source: TerrainConstraintSource) =>
    set(
      produce((s) => {
        s.terrainConstraintSource = source
      }),
    ),
  updateCustomConstraintInventory: ({ inventory, fileName }) =>
    set(
      produce((s) => {
        s.customConstraintInventory = inventory
        s.customConstraintInventoryFileName = fileName
      }),
    ),
  clearCustomConstraintInventory: () =>
    set(
      produce((s) => {
        s.customConstraintInventory = blankPieceInventory
        s.customConstraintInventoryFileName = ''
      }),
    ),
  resetSettings: () => {
    graphicsTierLoadGeneration += 1
    resetStoredSettings()
    set({
      ...SETTINGS_DEFAULTS,
      isPickingSymmetryCenter: false,
      effectiveGraphicsTier: 'low',
      textureLoadStatus: 'idle',
      textureLoadProgress: { loaded: 0, total: 0 },
    })
  },
  setLookSettings: (settings) =>
    set((state) => ({
      lookSettings: sanitizeLookSettings({
        ...state.lookSettings,
        ...settings,
      }),
    })),
  setHotkeyOverrides: (overrides) =>
    set({
      hotkeyOverrides: sanitizeHotkeyOverrides(overrides).overrides,
    }),
  setIsLookSettingsDialogOpen: (open) =>
    set({ isLookSettingsDialogOpen: open }),
  setGenericSolidCapColor: (color: string) =>
    set({ genericSolidCapColor: color }),
  setGenericSolidSideColor: (color: string) =>
    set({ genericSolidSideColor: color }),
  setGenericFluidCapColor: (color: string) =>
    set({ genericFluidCapColor: color }),
  setGenericFluidSideColor: (color: string) =>
    set({ genericFluidSideColor: color }),
  resetGenericTerrainColors: () =>
    set((state) => resetGenericTerrainColorSettings(state)),
  resetLightPositions: () =>
    set(
      produce((s) => {
        s.lightPositions = {}
      }),
    ),
})

export default createUISlice
