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
import useEvent from '../hooks/useEvent'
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
import { saveMapPortraitWithoutUndo } from '../store/store'
import { lazyWithRetry } from '../utils/lazyWithRetry'
import { getBoardHex3DCoords, getTopViewLevel } from '../utils/map-utils'
import { canvasToMapPortrait } from '../utils/mapPortrait'
import { fitPointsAtAngle } from '../utils/fitPointsAtAngle'
import {
  EVENTS,
  HEXGRID_HEX_APOTHEM,
  HEXGRID_HEX_RADIUS,
} from '../utils/constants'
import { Vector3 } from 'three'
import { useSnackbar } from 'notistack'
import ThreeDLoadingFallback from '../world/ThreeDLoadingFallback'
import CreateMapFormDialog from './CreateMapFormDialog'
import CropMapPortraitDialog from './CropMapPortraitDialog'
import EditMapFormDialog from './EditMapFormDialog'
import { HeaderNav } from './HeaderNav'
import LoadMapFromUrlDialog from './LoadMapFromUrlDialog'
import MapQrCodeDialog from './MapQrCodeDialog'
import MyMapsDialog from './MyMapsDialog'
import { LoadFileHiddenInputs } from './LoadFileHiddenInputs'
import { DIALOGS } from './dialogNames'
import WhatsNewDialog, { releaseNoteEntries } from './WhatsNewDialog'
// 1. Define your lazy-loaded components
const ReactPdfRoot = lazyWithRetry(() => import('../pdf-map/ReactPdfRoot'))
const World = lazyWithRetry(() => import('../world/World'))
// Keep the reports out of the startup bundle.
const AnalysisDialog = lazyWithRetry(() => import('../analysis/AnalysisDialog'))
const PiecesGridDialog = lazyWithRetry(() => import('./PiecesGridDialog'))
import { useApplyHotkeys } from '../controls/useApplyHotkeys'
import { useHotkeyConfig } from '../controls/useHotkeyConfig'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
import MapPictureMode from './MapPictureMode'
import { TOUCH_FIRST_MEDIA_QUERY } from '../hooks/useMediaQuery'

let maxLevelCache: {
  pieces?: AppState['boardPieces']
  hexes?: AppState['boardHexes']
  markers?: AppState['hexMap']['objectiveMarkers']
  level: number
} = { level: 0 }

type PictureSession = {
  viewingLevel: number
  cameraMode: AppState['cameraMode']
  position: [number, number, number] | null
  target: [number, number, number] | null
  zoom: number
  canvasSize: string
  cameraFov: number
  isAutomaticCameraFov: boolean
  isOrthoCam: boolean
  graphicsTier: AppState['graphicsTier']
  lights: boolean
  lookSettings: AppState['lookSettings']
}

const nextFrame = () =>
  new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()))

const getCanvasSize = () => {
  const canvas = document.querySelector('.editor-canvas canvas')
  return canvas ? `${canvas.clientWidth}x${canvas.clientHeight}` : ''
}

// Selectors run on every store change, hover included: only walk a new board.
function selectMaxLevel({ boardPieces, boardHexes, hexMap }: AppState) {
  const markers = hexMap.objectiveMarkers
  if (
    markers !== maxLevelCache.markers ||
    boardPieces !== maxLevelCache.pieces ||
    boardHexes !== maxLevelCache.hexes
  ) {
    maxLevelCache = {
      pieces: boardPieces,
      hexes: boardHexes,
      markers,
      level: getTopViewLevel(boardPieces, boardHexes, markers),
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
  const analyzing = useBoundStore((s) => s.currentDialog === DIALOGS.analyze)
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
  const [pictureStep, setPictureStep] = useState<'off' | 'framing' | 'review'>(
    'off',
  )
  const [capturedPicture, setCapturedPicture] = useState('')
  const [pictureCropOpen, setPictureCropOpen] = useState(false)
  const [useAsMapPicture, setUseAsMapPicture] = useState(true)
  const pictureSession = useRef<PictureSession | null>(null)
  const { publish } = useEvent()
  const { enqueueSnackbar } = useSnackbar()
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
  const isLandscape = useMediaQuery(PHONE_LANDSCAPE_QUERY)
  const isTouchFirst = useMediaQuery(TOUCH_FIRST_MEDIA_QUERY)
  const leftHandedLayout = useBoundStore((s) => s.isLeftHandedLayout)
  useBackButton(settingsOpen && isPhone && pictureStep === 'off', closeSettings)

  function enterPictureMode() {
    if (pictureStep !== 'off') return
    const state = useBoundStore.getState()
    const controls = cameraControlsRef.current
    const position = controls?.getPosition(new Vector3())
    const target = controls?.getTarget(new Vector3())
    const highQualityUnavailable =
      state.textureLoadStatus === 'loading' ||
      state.textureLoadStatus === 'fallback' ||
      state.textureLoadStatus === 'error'
    const highQuality =
      state.useHighQualityForPicture && !highQualityUnavailable
    pictureSession.current = {
      viewingLevel: state.viewingLevel,
      cameraMode: state.cameraMode,
      position: position ? [position.x, position.y, position.z] : null,
      target: target ? [target.x, target.y, target.z] : null,
      zoom: controls?.camera.zoom ?? 1,
      canvasSize: getCanvasSize(),
      cameraFov: state.cameraFov,
      isAutomaticCameraFov: state.isAutomaticCameraFov,
      isOrthoCam: state.isOrthoCam,
      graphicsTier: state.graphicsTier,
      lights: state.isLightsAndShadowsRender,
      lookSettings: {
        ...state.lookSettings,
        keyDirection: [...state.lookSettings.keyDirection],
      },
    }
    const pictureZoom = pictureSession.current.zoom
    if (state.cameraMode === 'birdsEye') {
      state.setCameraMode('free')
      window.requestAnimationFrame(() => {
        const controls = cameraControlsRef.current
        if (!controls || !position || !target) return
        controls.setLookAt(
          position.x,
          position.y,
          position.z,
          target.x,
          target.y,
          target.z,
          false,
        )
        if (state.isOrthoCam) controls.zoomTo(pictureZoom, false)
      })
    }
    state.setPictureCaptureOptions({
      transparentBackground: state.lookSettings.transparentPictureBackground,
      highQuality,
    })
    state.toggleHoveredPieceID('')
    state.toggleHoveredHex(undefined)
    state.toggleHoveredWorldPoint(undefined)
    state.setLaurAddonAim(null)
    // The whole map, also when only its lower levels were in view
    state.toggleViewingLevel(
      getTopViewLevel(
        state.boardPieces,
        state.boardHexes,
        state.hexMap.objectiveMarkers,
      ),
    )
    state.toggleIsTakingPicture(true)
    setUseAsMapPicture(true)
    setCapturedPicture('')
    setPictureStep('framing')
    if (highQuality) void state.setGraphicsTier('high')
  }

  const closePictureMode = React.useCallback(async () => {
    const session = pictureSession.current
    if (!session) return
    const state = useBoundStore.getState()
    const transparentPreference =
      state.lookSettings.transparentPictureBackground
    try {
      state.setLookSettings({
        ...session.lookSettings,
        transparentPictureBackground: transparentPreference,
      })
      useBoundStore.setState({
        cameraFov: session.cameraFov,
        isAutomaticCameraFov: session.isAutomaticCameraFov,
      })
      state.toggleIsOrthoCam(session.isOrthoCam)
      try {
        await state.setGraphicsTier(session.graphicsTier)
      } catch (error) {
        console.error(
          'Could not restore graphics quality after picture mode',
          error,
        )
      }
      state.toggleIsLightsAndShadowsRender(session.lights)
      state.setCameraMode(session.cameraMode)
      state.toggleViewingLevel(session.viewingLevel)
    } catch (error) {
      console.error('Could not fully restore picture mode state', error)
    } finally {
      state.toggleIsTakingPicture(false)
      state.setPictureCaptureOptions(null)
      pictureSession.current = null
      setPictureCropOpen(false)
      setCapturedPicture('')
      setPictureStep('off')
    }
    // The dock takes its room back first. That changes the automatic lens, and
    // with it the camera's distance.
    for (let frame = 0; frame < 30; frame += 1) {
      await nextFrame()
      if (getCanvasSize() === session.canvasSize) break
    }
    await nextFrame()
    await nextFrame()
    const controls = cameraControlsRef.current
    if (!controls || !session.position || !session.target) return
    void controls.setLookAt(...session.position, ...session.target, false)
    if (session.isOrthoCam || session.cameraMode === 'birdsEye')
      void controls.zoomTo(session.zoom, false)
  }, [])

  const handlePictureCaptured = React.useCallback((picture: string) => {
    setCapturedPicture(picture)
    setPictureStep('review')
  }, [])

  async function takePicture() {
    for (let frame = 0; frame < 3; frame += 1) await nextFrame()
    if (!publish(EVENTS.savePng)) {
      enqueueSnackbar('Could not capture the map picture', {
        variant: 'error',
      })
    }
  }

  function fitPictureMap() {
    const state = useBoundStore.getState()
    const controls = cameraControlsRef.current
    const canvas = document.querySelector('.editor-canvas canvas')
    const toolbar = document.querySelector('.picture-mode-toolbar')
    if (!controls || !canvas || !toolbar) return
    const points = Object.values(state.boardHexes)
      .filter((hex) => hex.boardPieceUID)
      .flatMap((hex) => {
        const { x, y, z } = getBoardHex3DCoords(hex)
        return [-1, 1].flatMap((side) => [
          new Vector3(x + side * HEXGRID_HEX_APOTHEM, y, z),
          new Vector3(x, y, z + side * HEXGRID_HEX_RADIUS),
        ])
      })
    // Clear of the bar, which is below the map or beside it
    const view = canvas.getBoundingClientRect()
    const levels = document
      .querySelector('.picture-mode-level')
      ?.getBoundingClientRect()
    const bar = toolbar.getBoundingClientRect()
    const isBeside = bar.width < view.width / 2 && bar.height > view.height / 2
    const isLeft = isBeside && bar.left < view.width / 2
    const margin = 24
    const inset = {
      left: margin + (isLeft ? bar.right - view.left : 0),
      right: margin + (isBeside && !isLeft ? view.right - bar.left : 0),
      bottom: margin + (isBeside ? 0 : view.bottom - bar.top),
    }
    fitPointsAtAngle(controls, points, {
      left: -1 + (2 * inset.left) / view.width,
      right: 1 - (2 * inset.right) / view.width,
      bottom: -1 + (2 * inset.bottom) / view.height,
      // Under the level buttons, except where height is short
      top:
        1 -
        (2 * (margin + (levels && !isBeside ? levels.bottom - view.top : 0))) /
          view.height,
    })
  }

  const changePictureQuality = React.useCallback((enabled: boolean) => {
    const state = useBoundStore.getState()
    if (enabled) {
      void state.setGraphicsTier('high')
      return
    }
    const session = pictureSession.current
    if (!session) return
    void state.setGraphicsTier(session.graphicsTier).finally(() => {
      useBoundStore.getState().toggleIsLightsAndShadowsRender(session.lights)
    })
  }, [])

  async function finishPicture() {
    if (useAsMapPicture && capturedPicture) {
      try {
        const image = new Image()
        image.src = capturedPicture
        await image.decode()
        const state = useBoundStore.getState()
        const transparent =
          state.pictureCaptureOptions?.transparentBackground ??
          state.lookSettings.transparentPictureBackground
        saveMapPortraitWithoutUndo(
          canvasToMapPortrait(
            image,
            image.naturalWidth,
            image.naturalHeight,
            transparent,
          ),
        )
      } catch (error) {
        console.error('Could not save the map picture', error)
        enqueueSnackbar('Could not save the map picture', {
          variant: 'error',
        })
        return
      }
    }
    await closePictureMode()
  }

  useBackButton(pictureStep !== 'off', () => {
    if (pictureCropOpen) setPictureCropOpen(false)
    else void closePictureMode()
  })
  useEffect(() => {
    if (pictureStep === 'off') return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || pictureCropOpen) return
      event.preventDefault()
      event.stopPropagation()
      void closePictureMode()
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [closePictureMode, pictureCropOpen, pictureStep])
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
    isFramingPicture: pictureStep === 'framing',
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
      {pictureCropOpen && (
        <CropMapPortraitDialog
          open
          picture={capturedPicture}
          onSave={setCapturedPicture}
          onClose={() => setPictureCropOpen(false)}
        />
      )}
      <EditPieceInventoryDialog />
      <ViewMapInventoryDialog />
      {analyzing && (
        <Suspense fallback={null}>
          <AnalysisDialog />
        </Suspense>
      )}
      {hasOpenedPiecesGrid && (
        <Suspense fallback={null}>
          <PiecesGridDialog cameraControlsRef={cameraControlsRef} />
        </Suspense>
      )}
      <LoadMapFromUrlDialog />
      <MyMapsDialog />
      <MapQrCodeDialog />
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
        {pictureStep === 'off' && (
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
        )}
        <div ref={setSnackbarRoot} className="snackbar-lane" />
        <div
          className="editor-workspace"
          data-settings-open={settingsOpen && pictureStep === 'off'}
        >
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
                    onPictureCaptured={handlePictureCaptured}
                  />
                </Suspense>
              )}
              {!isPdfOpen && pictureStep === 'off' && (
                <CameraPill
                  cameraControlsRef={cameraControlsRef}
                  mapGroupRef={mapGroupRef}
                  onTakeMapPicture={enterPictureMode}
                />
              )}
              {!isPdfOpen && pictureStep === 'off' && !isLandscape && (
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
            {!isPdfOpen && pictureStep === 'off' && (
              <BuildDock
                actions={buildActions}
                cameraControlsRef={cameraControlsRef}
                isResizing={isResizing}
                setIsResizing={setIsResizing}
                onResizeShiftMapLoad={onResizeShiftMapLoad}
              />
            )}
          </div>
          {settingsOpen && pictureStep === 'off' && (
            <SettingsPanel onClose={closeSettings} />
          )}
        </div>
        {pictureStep !== 'off' && (
          <MapPictureMode
            step={pictureStep}
            picture={capturedPicture}
            mapName={hexMap.name}
            isTouch={isTouchFirst}
            leftHanded={leftHandedLayout}
            useAsMapPicture={useAsMapPicture}
            onUseAsMapPictureChange={setUseAsMapPicture}
            cameraControlsRef={cameraControlsRef}
            onTakePicture={takePicture}
            onFitMap={fitPictureMap}
            levelActions={buildActions}
            onClose={() => void closePictureMode()}
            onRetake={() => {
              setCapturedPicture('')
              setPictureStep('framing')
            }}
            onDone={() => void finishPicture()}
            onCrop={() => setPictureCropOpen(true)}
            onHighQualityChange={changePictureQuality}
          />
        )}
      </div>
    </>
  )
}
