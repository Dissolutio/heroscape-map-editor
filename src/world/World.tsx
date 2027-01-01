import {
  consumeInspectionPointerEvent,
  isConflictInspectionButton,
  useConflictInspectionInput,
} from './ConflictInspectionVisual'
import { useConflictInspection } from './conflictInspection'
import { Button } from '@/components/ui/button'
import { useClickAway } from '../hooks/useClickAway'
import * as Sentry from '@sentry/react'
import {
  Billboard,
  Bvh,
  type CameraControls,
  OrthographicCamera,
  PerspectiveCamera,
  Stars,
  Text,
} from '@react-three/drei'
import { Canvas, events, useThree } from '@react-three/fiber'
import { Profiler } from 'react'
import type React from 'react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  Group,
  Object3DEventMap,
  PerspectiveCamera as ThreePerspectiveCamera,
  WebGLRenderer,
} from 'three'
import SelectedPieceReadout from '../controls/SelectedPieceReadout'
import { deleteSelectedPieces } from '../controls/deleteSelectedPieces'
import { E2EStatus } from '../e2e/E2EStatus'
import { ReadySignal } from '../e2e/ReadySignal'
import { TestBridge } from '../e2e/TestBridge'
import useBoundStore from '../store/store'
import { pickPieceAsPenMode } from '../hooks/useMiddleClickPickPenMode'
import Lights from './Lights'
import LookSettingsApplier from './LookSettingsApplier'
import MapDisplay3D from './MapDisplay3D'
import AutoZoomToMap from './camera/AutoZoomToMap'
import MyCameraControls from './camera/MyCameraControls'
import { DragContext } from './drag/DragContext'
import { BoxSelectionController } from './BoxSelectionController'
import { TouchBoxSelection } from './TouchBoxSelection'
import TakeAPictureBox from './camera/TakeAPictureBox'
import PerspectiveFovApplier from './camera/PerspectiveFovApplier'
import SelectionContextMenu from '../selection/SelectionContextMenu'
import {
  getVisibleSelectionPieces,
  type SelectionMenuContext,
} from '../selection/selectionMenuActions'
import { getSelectionMenuHoveredPieceID } from '../selection/selectionMenuPointer'
import ShadowMapInvalidator from './ShadowMapInvalidator'
import {
  PerformanceOverlay,
  PerformanceProbeGate,
} from '../performance/PerformanceOverlay'
import {
  isPerformanceEventsDisabled,
  isPerformanceEnabled,
  recordReactRender,
} from '../performance/performance'
import { clearLastPointerWorldPoint } from './hoverWorldPoint'
import ActionLog from './ActionLog'
import { useMuiMediaQuery } from '../layout/useMuiMediaQuery'
import {
  collectWebGLDiagnostics,
  collectWebGLDiagnosticsFromCanvas,
  createWebGLRenderer,
  type WebGLDiagnostics,
  WebGLContextCreationError,
} from './webglContext'
import {
  cancelDragForModeChange,
  getDragState,
  registerTouchContextMenuHandler,
} from './drag/dragController'
import { filterBirdsEyeIntersections } from './birdsEyePicking'
import {
  didLastPointerGestureMove,
  startPointerGestureTracking,
} from '../utils/pointerGesture'
import { installPieceWheelRotation } from './pieceWheelRotation'

const NARROW_WORLD_WIDTH_PX = 680

const BILLBOARD_WARMUP_MS = 4000
const WEBGL_FAILURE_SESSION_KEY = 'webgl-context-failure-reported'
let webglFailureReported = false
let webglFailureDiagnostics: WebGLDiagnostics | null = null

function PieceWheelRotation() {
  const canvas = useThree((state) => state.gl.domElement)
  useEffect(() => installPieceWheelRotation(canvas), [canvas])
  return null
}

const createWorldEvents: typeof events = (store) => {
  const pointer = events(store)
  return {
    ...pointer,
    handlers: pointer.handlers && {
      ...pointer.handlers,
      onPointerUp: (event) => {
        if (
          !isConflictInspectionButton(event) &&
          !consumeInspectionPointerEvent(event)
        )
          pointer.handlers?.onPointerUp(event)
      },
      onClick: (event) => {
        if (
          !isConflictInspectionButton(event) &&
          !consumeInspectionPointerEvent(event)
        )
          pointer.handlers?.onClick(event)
      },
    },
    filter: (intersections) =>
      useBoundStore.getState().cameraMode === 'birdsEye'
        ? filterBirdsEyeIntersections(intersections)
        : intersections,
  }
}

const isTauri = () =>
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

const getWebGLEnvironment = () => ({
  userAgent: navigator.userAgent,
  devicePixelRatio: window.devicePixelRatio,
  tauri: isTauri(),
})

const hasReportedWebGLFailure = () => {
  if (webglFailureReported) {
    return true
  }

  try {
    if (sessionStorage.getItem(WEBGL_FAILURE_SESSION_KEY)) {
      webglFailureReported = true
      return true
    }
  } catch {
    webglFailureReported = true
    return false
  }
  webglFailureReported = true
  return false
}

function getSessionWebGLFailure() {
  let diagnostics = webglFailureDiagnostics

  if (!diagnostics) {
    try {
      const saved = sessionStorage.getItem(WEBGL_FAILURE_SESSION_KEY)
      if (saved) {
        const parsed: unknown = JSON.parse(saved)
        if (
          typeof parsed === 'object' &&
          parsed !== null &&
          'attempts' in parsed &&
          Array.isArray(parsed.attempts)
        ) {
          diagnostics = parsed as WebGLDiagnostics
          webglFailureDiagnostics = diagnostics
          webglFailureReported = true
        }
      }
    } catch {
      return null
    }
  }

  if (!diagnostics) {
    return null
  }

  const error = new WebGLContextCreationError(diagnostics.attempts)
  error.diagnostics = diagnostics
  return error
}

function handleWebGLFailure(error: WebGLContextCreationError) {
  const diagnostics =
    error.diagnostics ??
    collectWebGLDiagnosticsFromCanvas(
      error.attempts,
      getWebGLEnvironment(),
      document.createElement('canvas'),
    )
  error.diagnostics = diagnostics
  webglFailureDiagnostics = diagnostics

  Sentry.setTag('webgl', 'failed')
  Sentry.setTag('webglRenderer', diagnostics.renderer ?? 'unavailable')
  if (!hasReportedWebGLFailure()) {
    Sentry.setContext('webgl', diagnostics)
    try {
      sessionStorage.setItem(
        WEBGL_FAILURE_SESSION_KEY,
        JSON.stringify(diagnostics),
      )
    } catch {
      webglFailureReported = true
    }
  }
}

function handleWebGLReady(renderer: WebGLRenderer) {
  if (!isTauri()) {
    return
  }

  const diagnostics = collectWebGLDiagnostics(
    [],
    getWebGLEnvironment(),
    renderer.getContext(),
    renderer.capabilities.isWebGL2,
  )
  Sentry.setTag('webgl', diagnostics.softwareRendererGuess ? 'software' : 'ok')
  Sentry.setTag('webglRenderer', diagnostics.renderer ?? 'unknown')
  Sentry.setContext('webgl', diagnostics)
}

function WebGLFailure({ error }: { error: unknown }) {
  const [copyStatus, setCopyStatus] = useState('')
  const diagnostics =
    error instanceof WebGLContextCreationError ? error.diagnostics : undefined
  const errorMessage =
    error instanceof Error ? error.message : String(error ?? 'Unknown error')

  const copyDiagnostics = async () => {
    const text = JSON.stringify(
      { error: errorMessage, ...diagnostics },
      null,
      2,
    )
    try {
      await navigator.clipboard.writeText(text)
      setCopyStatus('Diagnostics copied')
    } catch {
      setCopyStatus('Could not copy diagnostics')
    }
  }

  return (
    <div
      data-testid="webgl-failure"
      role="alert"
      className="flex h-full items-center justify-center p-6"
    >
      <div className="flex max-w-[560px] flex-col items-center gap-4 text-center">
        <h1 className="m-0 font-normal text-2xl">
          The 3D view could not start
        </h1>
        <p className="m-0 text-muted-foreground">
          This device could not create a WebGL graphics context. Print is still
          available.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            variant="default"
            onClick={() => useBoundStore.getState().toggleIsPdfOpen(true)}
          >
            Open Print
          </Button>
          <Button onClick={copyDiagnostics}>Copy diagnostics</Button>
        </div>
        {copyStatus && (
          <p aria-live="polite" className="m-0 text-muted-foreground">
            {copyStatus}
          </p>
        )}
      </div>
    </div>
  )
}

const CanvasWithWebGLBoundary = Sentry.withErrorBoundary(Canvas, {
  fallback: ({ error }) => {
    if (!(error instanceof WebGLContextCreationError)) {
      throw error
    }
    return <WebGLFailure error={error} />
  },
  onError: (error) => {
    if (error instanceof WebGLContextCreationError) {
      handleWebGLFailure(error)
    }
  },
})

function WebGLCanvas(props: React.ComponentProps<typeof Canvas>) {
  const [sessionFailure] = useState(getSessionWebGLFailure)
  return sessionFailure ? (
    <WebGLFailure error={sessionFailure} />
  ) : (
    <CanvasWithWebGLBoundary {...props} />
  )
}

function BillboardWarmup() {
  const [isVisible, setIsVisible] = useState(true)

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setIsVisible(false)
    }, BILLBOARD_WARMUP_MS)

    return () => window.clearTimeout(timeoutId)
  }, [])

  if (!isVisible) {
    return null
  }

  // Keep this tiny and off-screen: it only exists to force billboard init
  // before user-facing billboards are toggled on.
  return (
    <Billboard position={[0, 0, 0]}>
      <Text font="/fonts/Inter_18pt-Bold.ttf" fontSize={0.14} color={'white'}>
        .
      </Text>
    </Billboard>
  )
}

// CameraControls listens directly to the canvas, so panning and orbiting stay
// available while map edits are handled by the Resize / Shift panel.
function PausePiecePicking() {
  const get = useThree((s) => s.get)
  useEffect(() => {
    const { events, setEvents } = get()
    setEvents({ enabled: false })
    return () => setEvents({ enabled: events.enabled })
  }, [get])
  return null
}

const World = ({
  isResizing,
  mapFrameRevision,
  cameraControlsRef,
  mapGroupRef,
  onPictureCaptured,
}: {
  cameraControlsRef: React.RefObject<CameraControls>
  mapGroupRef: React.RefObject<Group<Object3DEventMap>>
  isResizing: boolean
  mapFrameRevision: number
  onPictureCaptured: (picture: string) => void
}) => {
  useConflictInspectionInput()
  const inspection = useConflictInspection()
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const unsupportedPieceUIDs = useBoundStore((s) => s.unsupportedPieceUIDs)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const isShowStartZones = useBoundStore((s) => s.isShowStartZones)
  const isShowGlyphs = useBoundStore((s) => s.isShowGlyphs)
  const setSelectedPieceIDs = useBoundStore((s) => s.setSelectedPieceIDs)
  const includeVCContent = useBoundStore((s) => s.includeVCContent)
  const convertVoidMatToMarkers = useBoundStore(
    (s) => s.convertVoidMatToMarkers,
  )
  const convertVoidMarkersToMat = useBoundStore(
    (s) => s.convertVoidMarkersToMat,
  )
  const isDraggingPiece = useBoundStore((s) => s.isDraggingPiece)
  const isOrthoCam = useBoundStore((s) => s.isOrthoCam)
  const isBirdsEye = useBoundStore((s) => s.cameraMode === 'birdsEye')
  const cameraMode = useBoundStore((s) => s.cameraMode)
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const isFrameloopDemand = useBoundStore((s) => s.isFrameloopDemand)
  const isTakingPicture = useBoundStore((s) => s.isTakingPicture)
  const isShowActionLog = useBoundStore((s) => s.isShowActionLog)
  const selectedObjectiveMarkerUID = useBoundStore(
    (s) => s.selectedObjectiveMarkerUID,
  )
  const isTouchBoxing = useBoundStore((s) => s.touchBox !== null)
  const isPickingSymmetryCenter = useBoundStore(
    (s) => s.isPickingSymmetryCenter,
  )
  const isPdfOpen = useBoundStore((s) => s.isPdfOpen)
  const { isSmallScreenWidth } = useMuiMediaQuery()
  const worldContainerRef = useRef<HTMLDivElement>(null)
  const [isNarrowWorld, setIsNarrowWorld] = useState(
    typeof window === 'undefined'
      ? false
      : window.innerWidth < NARROW_WORLD_WIDTH_PX,
  )
  const [isTabActive, setIsTabActive] = useState(true)
  const perspectiveCameraRef = useRef<ThreePerspectiveCamera>(null)
  const previousCameraMode = useRef(cameraMode)
  const rightPointerDown = useRef<{ x: number; y: number } | null>(null)
  const rightPointerUp = useRef<{ x: number; y: number } | null>(null)
  const rightContextMenuRequest = useRef<{ x: number; y: number } | null>(null)
  const rightClickPieceID = useRef('')
  const [selectionMenuAnchor, setSelectionMenuAnchor] = useState<{
    left: number
    top: number
  } | null>(null)
  const [selectionMenuSeedPieceIDs, setSelectionMenuSeedPieceIDs] = useState<
    string[]
  >([])
  const [selectionMenuTargetPieceUID, setSelectionMenuTargetPieceUID] =
    useState('')
  // const isTakingPicture = useBoundStore(s => s.isTakingPicture)
  const toggleHoveredPieceID = useBoundStore((s) => s.toggleHoveredPieceID)
  const toggleSelectedPieceID = useBoundStore((s) => s.toggleSelectedPieceID)
  const setSelectedObjectiveMarkerUID = useBoundStore(
    (s) => s.setSelectedObjectiveMarkerUID,
  )
  const closeSelectionMenu = () => setSelectionMenuAnchor(null)
  useEffect(() => startPointerGestureTracking(() => true), [])
  useEffect(() => {
    const query = window.matchMedia('(pointer: coarse) and (hover: none)')
    const update = () => useBoundStore.getState().setIsTouchFirst(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    if (previousCameraMode.current === cameraMode) return
    previousCameraMode.current = cameraMode
    cancelDragForModeChange()
  }, [cameraMode])
  const handleRightClickPiece = (uid: string) => {
    if (useBoundStore.getState().isTakingPicture) return
    rightClickPieceID.current = uid
  }
  const handleContainerPointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (useBoundStore.getState().isTakingPicture) return
    // React passes events from portals (the selection menu, dialogs) up
    // through this container. Only presses on the 3D view itself count:
    // a press on a menu item must not close the menu before its click runs.
    if (!event.currentTarget.contains(event.target as Node)) return
    if (event.button === 0) closeSelectionMenu()
    if (event.button !== 2) return
    rightContextMenuRequest.current = null
    rightPointerDown.current = { x: event.clientX, y: event.clientY }
    rightPointerUp.current = null
    rightClickPieceID.current = getSelectionMenuHoveredPieceID()
  }
  const openSelectionMenuAfterRightClick = (position: {
    x: number
    y: number
  }) => {
    const down = rightPointerDown.current
    const up = rightPointerUp.current
    rightPointerDown.current = null
    rightPointerUp.current = null
    if (!down || !up || didLastPointerGestureMove(2)) {
      return
    }

    const state = useBoundStore.getState()
    if (
      state.isTakingPicture ||
      state.isDraggingPiece ||
      getDragState().phase !== 'idle'
    )
      return
    const visiblePieces = getVisibleSelectionPieces(
      state.boardPieces,
      state.boardHexes,
      state.viewingLevel,
      state.isShowStartZones,
      state.isShowGlyphs,
    )
    if (!visiblePieces.length) return

    const pieceID = visiblePieces.some(
      (piece) => piece.uid === rightClickPieceID.current,
    )
      ? rightClickPieceID.current
      : ''
    rightClickPieceID.current = ''
    setSelectionMenuTargetPieceUID(pieceID)
    if (pieceID && !state.selectedPieceIDs.includes(pieceID)) {
      state.setSelectedPieceIDs([pieceID])
    }
    setSelectionMenuSeedPieceIDs(useBoundStore.getState().selectedPieceIDs)
    setSelectionMenuAnchor({ left: position.x, top: position.y })
  }
  const handleContainerPointerUp = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (useBoundStore.getState().isTakingPicture) return
    if (event.button === 2) {
      rightPointerUp.current = { x: event.clientX, y: event.clientY }
      const request = rightContextMenuRequest.current
      if (request) {
        rightContextMenuRequest.current = null
        queueMicrotask(() => openSelectionMenuAfterRightClick(request))
      }
    }
  }
  const handleCanvasContextMenu = (event: React.MouseEvent<HTMLDivElement>) => {
    if (useBoundStore.getState().isTakingPicture) return
    if (!(event.target instanceof HTMLCanvasElement)) return
    event.preventDefault()
    if (event.button !== 2) return

    const position = { x: event.clientX, y: event.clientY }
    if (rightPointerUp.current) {
      queueMicrotask(() => openSelectionMenuAfterRightClick(position))
    } else {
      rightContextMenuRequest.current = position
    }
  }

  useEffect(() => {
    if (isDraggingPiece) setSelectionMenuAnchor(null)
  }, [isDraggingPiece])

  const selectionMenuContext: SelectionMenuContext = {
    seedPieceIDs: selectionMenuSeedPieceIDs,
    selectedPieceIDs,
    unsupportedPieceUIDs,
    boardPieces,
    boardHexes,
    viewingLevel,
    isShowStartZones,
    isShowGlyphs,
    setSelectedPieceIDs,
    includeVCContent,
    convertVoidMatToMarkers,
    convertVoidMarkersToMat,
    contextPieceUID: selectionMenuTargetPieceUID,
    deleteSelectedPieces,
    pickPieceAsPen: (pieceUID) =>
      pickPieceAsPenMode(pieceUID, { preserveSelection: true }),
  }
  const openTouchSelectionMenu = useCallback(
    (uid: string, position: { x: number; y: number }) => {
      const state = useBoundStore.getState()
      const visiblePiece = getVisibleSelectionPieces(
        state.boardPieces,
        state.boardHexes,
        state.viewingLevel,
        state.isShowStartZones,
        state.isShowGlyphs,
      ).some((piece) => piece.uid === uid)
      if (!visiblePiece) return
      setSelectionMenuTargetPieceUID(uid)
      if (!state.selectedPieceIDs.includes(uid)) {
        state.setSelectedPieceIDs([uid])
      }
      setSelectionMenuSeedPieceIDs([
        ...useBoundStore.getState().selectedPieceIDs,
      ])
      setSelectionMenuAnchor({ left: position.x, top: position.y })
    },
    [],
  )
  useEffect(
    () => registerTouchContextMenuHandler(openTouchSelectionMenu),
    [openTouchSelectionMenu],
  )
  const handleClickAway = () => {
    toggleHoveredPieceID('')
    // toggleSelectedPieceID('')
  }
  useClickAway(worldContainerRef, handleClickAway)

  useEffect(() => {
    const handleVisibility = () => setIsTabActive(!document.hidden)
    document.addEventListener('visibilitychange', handleVisibility)
    return () =>
      document.removeEventListener('visibilitychange', handleVisibility)
  }, [])

  useEffect(() => {
    const container = worldContainerRef.current
    if (!container) return
    const updateNarrowState = () => {
      const nextIsNarrow = container.clientWidth < NARROW_WORLD_WIDTH_PX
      setIsNarrowWorld((current) =>
        current === nextIsNarrow ? current : nextIsNarrow,
      )
    }
    updateNarrowState()
    const observer = new ResizeObserver(updateNarrowState)
    observer.observe(container)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={worldContainerRef}
      onPointerDownCapture={isResizing ? undefined : handleContainerPointerDown}
      onPointerUpCapture={isResizing ? undefined : handleContainerPointerUp}
      onContextMenuCapture={
        isResizing ? (event) => event.preventDefault() : handleCanvasContextMenu
      }
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        backgroundColor: 'var(--black)',
      }}
    >
      <WebGLCanvas
        gl={(canvas) => {
          try {
            return createWebGLRenderer(canvas)
          } catch (error) {
            if (error instanceof WebGLContextCreationError) {
              handleWebGLFailure(error)
            }
            throw error
          }
        }}
        onCreated={({ gl }) => handleWebGLReady(gl)}
        events={
          isPerformanceEventsDisabled
            ? () => ({
                enabled: false,
                priority: 1,
                connected: undefined,
              })
            : createWorldEvents
        }
        onPointerMissed={(event) => {
          if (
            isTakingPicture ||
            isConflictInspectionButton(event) ||
            consumeInspectionPointerEvent(event)
          )
            return
          if (isResizing || event.button !== 0) {
            return
          }
          if (didLastPointerGestureMove(event.button)) return
          toggleHoveredPieceID('')
          toggleSelectedPieceID('')
          setSelectedObjectiveMarkerUID(null)
        }}
        onPointerLeave={() => {
          toggleHoveredPieceID('')
          clearLastPointerWorldPoint()
        }}
        /* Setting frameloop to "never" entirely halts the GPU loop when idle */
        frameloop={
          !isTabActive ? 'never' : isFrameloopDemand ? 'demand' : 'always'
        }
        shadows={isLightsAndShadowsRender && !isBirdsEye ? 'percentage' : false}
      >
        {/* <Stars
            radius={100}
            depth={50}
            count={50000}
            factor={4}
            saturation={0}
            fade
            speed={1}
          /> */}
        {!isResizing && !isTakingPicture && <PieceWheelRotation />}
        <BoxSelectionController
          enabled={
            !isResizing &&
            !isTakingPicture &&
            !isPdfOpen &&
            !isTouchBoxing &&
            !isPickingSymmetryCenter
          }
        />
        {!isTakingPicture && isTouchBoxing && <TouchBoxSelection />}
        {!isTakingPicture &&
          (isResizing || isTouchBoxing || isPickingSymmetryCenter) && (
            <PausePiecePicking />
          )}
        <LookSettingsApplier />
        <PerspectiveCamera
          ref={perspectiveCameraRef}
          position={[10, 10, 10]}
          fov={45} // only to start with: PerspectiveFovApplier sets the lens
          makeDefault={!isOrthoCam && !isBirdsEye}
        />
        <PerspectiveFovApplier
          cameraControlsRef={cameraControlsRef}
          perspectiveCameraRef={perspectiveCameraRef}
        />
        {/* // Example: FOV set to 15 (instead of the standard 50-75) and moved 1000 units away */}
        {/* <PerspectiveCamera
            makeDefault={!isOrthoCam}
            fov={15}
            position={[500, 500, 1000]}
            near={10}
            far={2000}
          /> */}
        <OrthographicCamera
          makeDefault={isOrthoCam || isBirdsEye}
          position={[100, 1000, 100]}
          zoom={30}
        />
        <Bvh firstHitOnly>
          {isPerformanceEnabled ? (
            <Profiler
              id="MapDisplay3D"
              onRender={(_, __, duration) => recordReactRender(duration)}
            >
              <MapDisplay3D
                mapGroupRef={mapGroupRef}
                onRightClickPiece={handleRightClickPiece}
              />
            </Profiler>
          ) : (
            <MapDisplay3D
              mapGroupRef={mapGroupRef}
              onRightClickPiece={handleRightClickPiece}
            />
          )}
        </Bvh>
        <PerformanceProbeGate />
        <ShadowMapInvalidator />
        <BillboardWarmup />
        <Lights />
        <MyCameraControls
          cameraControlsRef={cameraControlsRef}
          onCameraMove={closeSelectionMenu}
          isSelectionMenuOpen={selectionMenuAnchor !== null}
        />
        <DragContext cameraControlsRef={cameraControlsRef} />
        <AutoZoomToMap
          cameraControlsRef={cameraControlsRef}
          mapGroupRef={mapGroupRef}
          frameRevision={mapFrameRevision}
        />
        <TakeAPictureBox onPictureCaptured={onPictureCaptured} />
        {/* Readiness is shared with startup UI; browser hooks stay e2e-only. */}
        <ReadySignal mapGroupRef={mapGroupRef} />
        <TestBridge />
      </WebGLCanvas>
      {!isTakingPicture && inspection && (
        <div
          className="placement-preview-reason conflict-inspection-label"
          role="status"
          data-testid="conflict-inspection"
        >
          {inspection.label}
        </div>
      )}
      {!isTakingPicture && (
        <SelectionContextMenu
          anchorPosition={selectionMenuAnchor}
          context={selectionMenuContext}
          onClose={closeSelectionMenu}
        />
      )}
      {!isTakingPicture && <E2EStatus />}
      {!isTakingPicture &&
        !isPdfOpen &&
        isShowActionLog &&
        !(
          selectedObjectiveMarkerUID &&
          (isSmallScreenWidth || isNarrowWorld)
        ) && <ActionLog />}
      {isPerformanceEnabled && !isTakingPicture && <PerformanceOverlay />}
      {!isTakingPicture && (
        <SelectedPieceReadout cameraControlsRef={cameraControlsRef} />
      )}
      {/* <HoveredPieceReadout /> */}
    </div>
  )
}

export default World
