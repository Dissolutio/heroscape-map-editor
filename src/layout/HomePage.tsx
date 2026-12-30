import SettingsPanel from '../controls/SettingsPanel'
import { CameraPill } from '../controls/CameraPill'
import { useResolvedTheme } from '../hooks/useResolvedTheme'
import type { CameraControls } from '@react-three/drei'
import React, { Suspense, useEffect, useRef, useState } from 'react'
import type { Group, Object3DEventMap } from 'three'
import { BuildDock } from '../controls/BuildDock'
import { partitionResizeShiftMapLoads } from '../controls/resizeShiftMapLoads'
import {
  PHONE_DOCK_QUERY,
  PHONE_LANDSCAPE_QUERY,
} from '../controls/buildDock/layout'
import { LandscapeRail } from '../controls/landscape/LandscapeRail'
import UndoRedoButtonGroup from '../controls/UndoRedoButtonGroup'
import { type ReleaseNoteEntry, decideReleaseNotes } from '../data/releaseNotes'
import { isE2E, isWhatsNewE2EOptIn } from '../e2e/isE2E'
import { useAppReady } from '../e2e/useAppReady'
import useAppUpdater from '../hooks/useAppUpdater'
import useAutoLoadMapFile from '../hooks/useAutoLoadMapFile'
import { useBackButton } from '../hooks/useBackButton'
import { useMediaQuery } from '../hooks/useMediaQuery'
import useShipBowDeckJoinNotice from '../hooks/useShipBowDeckJoinNotice'
import { EditPieceInventoryDialog } from '../inventory/EditPieceInventoryDialog'
import ViewMapInventoryDialog from '../inventory/ViewMapInventoryDialog'
import { LS_KEYS } from '../local-storage/keys'
import {
  safeGetJSON,
  safeHasItem,
  safeSetItem,
} from '../local-storage/safeStorage'
import { useLocalPieceInventory } from '../local-storage/useLocalPieceInventory'
import { getStartingViewingLevel } from '../data/birdsEyeLevelCommands'
import useBoundStore, { type AppState } from '../store/store'
import { lazyWithRetry } from '../utils/lazyWithRetry'
import { getBoardPiecesMaxLevel } from '../utils/map-utils'
import ThreeDLoadingFallback from '../world/ThreeDLoadingFallback'
import CreateMapFormDialog from './CreateMapFormDialog'
import CropMapPortraitDialog from './CropMapPortraitDialog'
import EditMapFormDialog from './EditMapFormDialog'
import { HeaderNav } from './HeaderNav'
import LoadMapFromUrlDialog from './LoadMapFromUrlDialog'
import MyMapsDialog from './MyMapsDialog'
import { LoadFileHiddenInputs } from './LoadFileHiddenInputs'
import { DIALOGS } from './dialogNames'
import WhatsNewDialog, { releaseNoteEntries } from './WhatsNewDialog'
// 1. Define your lazy-loaded components
const ReactPdfRoot = lazyWithRetry(() => import('../pdf-map/ReactPdfRoot'))
const World = lazyWithRetry(() => import('../world/World'))
// The pieces grid is only needed when its dialog is open; loading it lazily
// keeps its table code out of the startup bundle.
const PiecesGridDialog = lazyWithRetry(() => import('./PiecesGridDialog'))
import { useApplyHotkeys } from '../controls/useApplyHotkeys'
import { useHotkeyConfig } from '../controls/useHotkeyConfig'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'

let maxLevelCache: {
  pieces?: AppState['boardPieces']
  hexes?: AppState['boardHexes']
  level: number
} = { level: 0 }

// Selectors run on every store change, hover included: only walk a new board.
function selectMaxLevel({ boardPieces, boardHexes }: AppState) {
  if (
    boardPieces !== maxLevelCache.pieces ||
    boardHexes !== maxLevelCache.hexes
  ) {
    maxLevelCache = {
      pieces: boardPieces,
      hexes: boardHexes,
      level: getBoardPiecesMaxLevel(boardPieces, boardHexes),
    }
  }
  return maxLevelCache.level
}

export default function HomePage({
  setSnackbarRoot,
}: {
  setSnackbarRoot: (root: HTMLDivElement | null) => void
}) {
  const showHotkeyHints = useHotkeyHintVisibility()
  // Keep the persisted personal inventory mirrored into zustand so terrain
  // constraints can use it even before the inventory dialog is opened.
  useLocalPieceInventory()
  useShipBowDeckJoinNotice()
  const cameraControlsRef = React.useRef<CameraControls>(null)
  const hexMap = useBoundStore((s) => s.hexMap)
  const isPdfOpen = useBoundStore((s) => s.isPdfOpen)
  const toggleViewingLevel = useBoundStore((s) => s.toggleViewingLevel)
  const mapGroupRef = React.useRef<Group<Object3DEventMap> | null>(null)
  const [isResizing, setIsResizing] = useState(false)
  const [mapFrameRevision, setMapFrameRevision] = useState(0)
  const resizeShiftMapLoads = useRef(0)
  useEffect(
    () =>
      useBoundStore.subscribe((state, previous) => {
        const loads = state.mapLoadRevision - previous.mapLoadRevision
        if (loads <= 0) return
        const partition = partitionResizeShiftMapLoads(
          loads,
          resizeShiftMapLoads.current,
        )
        resizeShiftMapLoads.current = partition.ownLoads
        if (partition.externalLoads > 0) setIsResizing(false)
      }),
    [],
  )
  useEffect(() => {
    if (isPdfOpen) setIsResizing(false)
  }, [isPdfOpen])
  const onResizeShiftMapLoad = (frameMap = false) => {
    resizeShiftMapLoads.current++
    if (frameMap) setMapFrameRevision((revision) => revision + 1)
  }
  // A number, so that a board change does not redraw the whole app.
  const maxLevel = useBoundStore(selectMaxLevel)
  const isAppReady = useAppReady()
  const isPiecesGridOpen = useBoundStore(
    (s) => s.currentDialog === DIALOGS.viewPiecesGrid,
  )
  // Load the grid on first open, then keep it mounted so its search and
  // filters survive closing it (for example after "Zoom To").
  const [hasOpenedPiecesGrid, setHasOpenedPiecesGrid] = useState(false)
  useEffect(() => {
    if (isPiecesGridOpen) setHasOpenedPiecesGrid(true)
  }, [isPiecesGridOpen])
  const { isCheckingUpdate, isUpdatePromptOpen } = useAppUpdater()
  const [isWhatsNewOpen, setIsWhatsNewOpen] = useState(false)
  const [whatsNewEntries, setWhatsNewEntries] = useState<ReleaseNoteEntry[]>([])
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsTrigger = useRef<HTMLButtonElement>(null)
  const theme = useResolvedTheme()
  React.useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  function closeSettings() {
    setSettingsOpen(false)
    settingsTrigger.current?.focus()
  }
  // On a phone the settings take the dock's place, so Back closes them.
  const isPhone = useMediaQuery(PHONE_DOCK_QUERY)
  const isLeftHandedLayout = useBoundStore((s) => s.isLeftHandedLayout)
  React.useLayoutEffect(() => {
    const root = document.getElementById('root')
    if (!root) return
    if (isPhone && isLeftHandedLayout) root.dataset.hand = 'left'
    else delete root.dataset.hand
    return () => {
      delete root.dataset.hand
    }
  }, [isLeftHandedLayout, isPhone])
  useBackButton(settingsOpen && isPhone, closeSettings)
  const isLandscape = useMediaQuery(PHONE_LANDSCAPE_QUERY)
  const [unread, setUnread] = useState(0)
  const startupCheckHandled = useRef(false)

  // EFFECT: update doc title
  useEffect(() => {
    if (hexMap.name) {
      const prevTitle = document.title
      document.title = hexMap.name
      return () => {
        document.title = prevTitle
      }
    }
  }, [hexMap.name])

  // USE EFFECT: toggle viewing level when new map is loaded. (Zooming to the
  // new map happens inside the 3D scene, see world/camera/AutoZoomToMap.tsx.)
  // biome-ignore lint/correctness/useExhaustiveDependencies: <run on map change>
  useEffect(() => {
    const { cameraMode, boardPieces: pieces } = useBoundStore.getState()
    toggleViewingLevel(
      cameraMode === 'birdsEye'
        ? getStartingViewingLevel({
            boardPieces: pieces,
            viewingLevel: maxLevel,
          })
        : maxLevel,
    )
  }, [hexMap.id])

  // USE EFFECT: a saved Medium or High graphics tier starts as Lowest every
  // session, so load its textures once at startup.
  useEffect(() => {
    const { graphicsTier, setGraphicsTier } = useBoundStore.getState()
    if (graphicsTier !== 'low') {
      void setGraphicsTier(graphicsTier)
    }
  }, [])

  // USE EFFECT: automatically load up map from URL, OR from file
  useAutoLoadMapFile()
  const { hotkeyConfig } = useHotkeyConfig()
  const buildActions = useApplyHotkeys({
    hotkeyConfig,
    cameraControlsRef,
    mapGroupRef,
    isResizing,
  })

  useEffect(() => {
    if (
      startupCheckHandled.current ||
      !isAppReady ||
      isCheckingUpdate ||
      isUpdatePromptOpen
    ) {
      return
    }
    startupCheckHandled.current = true

    const hasStoredId = safeHasItem(LS_KEYS.whatsNewLastSeen)
    if (hasStoredId === null) return
    const storedId = hasStoredId
      ? safeGetJSON<string>(LS_KEYS.whatsNewLastSeen)
      : null
    const decision = decideReleaseNotes(
      releaseNoteEntries,
      typeof storedId === 'string' ? storedId : null,
      true,
    )
    if (decision.shouldStore && decision.newestId) {
      safeSetItem(LS_KEYS.whatsNewLastSeen, JSON.stringify(decision.newestId))
      return
    }
    setUnread(decision.entriesToShow.length)
    if (decision.entriesToShow.length > 0 && (!isE2E || isWhatsNewE2EOptIn)) {
      setWhatsNewEntries(decision.entriesToShow)
      setIsWhatsNewOpen(true)
    }
  }, [isAppReady, isCheckingUpdate, isUpdatePromptOpen])

  const openLatestWhatsNew = () => {
    setWhatsNewEntries(releaseNoteEntries.slice(0, 5))
    setIsWhatsNewOpen(true)
  }

  const closeWhatsNew = () => {
    setUnread(0)
    setIsWhatsNewOpen(false)
    const newestId = releaseNoteEntries[0]?.id
    if (newestId) {
      safeSetItem(LS_KEYS.whatsNewLastSeen, JSON.stringify(newestId))
    }
  }

  return (
    <>
      <WhatsNewDialog
        open={isWhatsNewOpen}
        entries={whatsNewEntries}
        onClose={closeWhatsNew}
      />
      <CreateMapFormDialog />
      <EditMapFormDialog />
      <CropMapPortraitDialog />
      <EditPieceInventoryDialog />
      <ViewMapInventoryDialog />
      {hasOpenedPiecesGrid && (
        <Suspense fallback={null}>
          <PiecesGridDialog cameraControlsRef={cameraControlsRef} />
        </Suspense>
      )}
      <LoadMapFromUrlDialog />
      <MyMapsDialog />
      <LoadFileHiddenInputs />
      <div
        data-hotkey-hints={showHotkeyHints ? 'visible' : 'hidden'}
        style={{
          display: 'flex',
          width: '100%',
          height: '100dvh',
          padding: 0,
          margin: 0,
        }}
      >
        <HeaderNav
          unread={unread}
          onOpenWhatsNew={openLatestWhatsNew}
          settingsRef={settingsTrigger}
          settingsOpen={settingsOpen}
          onSettings={() => setSettingsOpen(!settingsOpen)}
          isResizing={isResizing}
          setIsResizing={setIsResizing}
          rail={isLandscape && <LandscapeRail actions={buildActions} />}
        />
        <div ref={setSnackbarRoot} className="snackbar-lane" />
        <div className="editor-workspace" data-settings-open={settingsOpen}>
          <div className="editor-main">
            <div className="editor-canvas">
              {isPdfOpen && (
                <Suspense fallback={<div>Loading page...</div>}>
                  <div className="absolute inset-0 overflow-auto">
                    <ReactPdfRoot />
                  </div>
                </Suspense>
              )}
              {!isPdfOpen && (
                <Suspense fallback={<ThreeDLoadingFallback />}>
                  <World
                    isResizing={isResizing}
                    mapFrameRevision={mapFrameRevision}
                    cameraControlsRef={cameraControlsRef}
                    mapGroupRef={mapGroupRef}
                  />
                </Suspense>
              )}
              {!isPdfOpen && (
                <CameraPill
                  cameraControlsRef={cameraControlsRef}
                  mapGroupRef={mapGroupRef}
                />
              )}
              {!isPdfOpen && !isLandscape && (
                <div
                  role="toolbar"
                  aria-label="Mobile build actions"
                  className="build-map-history"
                >
                  <div className="flex items-center justify-end gap-1">
                    <div className="desktop-undo-redo">
                      <UndoRedoButtonGroup compact />
                    </div>
                  </div>
                </div>
              )}
            </div>
            {!isPdfOpen && (
              <BuildDock
                actions={buildActions}
                cameraControlsRef={cameraControlsRef}
                isResizing={isResizing}
                setIsResizing={setIsResizing}
                onResizeShiftMapLoad={onResizeShiftMapLoad}
              />
            )}
          </div>
          {settingsOpen && <SettingsPanel onClose={closeSettings} />}
        </div>
      </div>
    </>
  )
}
