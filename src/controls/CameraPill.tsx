import { IconButton } from '@/components/ui/button'
import type { CameraControls } from '@react-three/drei'
import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import {
  MdCenterFocusStrong,
  MdExpandLess,
  MdLock,
  MdLockOpen,
  MdRestartAlt,
  MdViewInAr,
} from 'react-icons/md'
import type { Group } from 'three'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
import { getInfiniteMapContentBounds } from '../data/infiniteMap'
import useBoundStore from '../store/store'
import { zoomToMap } from '../utils/camera-utils'
import { triggerHaptic } from '../utils/haptics'
import { getBoardHexesRectangularMapDimensions } from '../utils/map-utils'
import { useHotkeyConfig } from './useHotkeyConfig'

export function CameraPill({
  cameraControlsRef,
  mapGroupRef,
}: {
  cameraControlsRef: RefObject<CameraControls>
  mapGroupRef: RefObject<Group>
}) {
  const locked = useBoundStore((s) => s.isCameraDisabled)
  const ortho = useBoundStore((s) => s.isOrthoCam)
  const isBirdsEye = useBoundStore((s) => s.cameraMode === 'birdsEye')
  const lockCamera = useBoundStore((s) => s.toggleIsCameraDisabled)
  const setOrtho = useBoundStore((s) => s.toggleIsOrthoCam)
  const { hotkeyLookup } = useHotkeyConfig()
  const showHotkeyHints = useHotkeyHintVisibility()
  const [dialOpen, setDialOpen] = useState(false)
  const dialRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const firstActionRef = useRef<HTMLButtonElement>(null)
  const holdTimer = useRef<number | null>(null)
  const longPressTriggered = useRef(false)
  const lockLabel = locked ? 'Unlock camera' : 'Lock camera'
  const projectionLabel = ortho
    ? 'Use perspective camera'
    : 'Use orthographic camera'
  const title = (label: string, key: string) =>
    showHotkeyHints && key ? `${label} (${key.toUpperCase()})` : label

  const zoom = () => {
    const state = useBoundStore.getState()
    const { width, length } = getBoardHexesRectangularMapDimensions(
      state.boardHexes,
    )
    zoomToMap(
      mapGroupRef,
      cameraControlsRef,
      width,
      length,
      isBirdsEye,
      getInfiniteMapContentBounds(state.hexMap, state.boardPieces),
    )
  }
  const clearHoldTimer = () => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }
  const openDial = (focusFirstAction = false) => {
    setDialOpen(true)
    if (focusFirstAction) {
      window.requestAnimationFrame(() => firstActionRef.current?.focus())
    }
  }
  const closeDial = () => {
    setDialOpen(false)
    triggerRef.current?.focus()
  }
  const runDialAction = (action: () => void) => {
    action()
    closeDial()
  }

  useEffect(() => {
    if (!dialOpen) return
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !dialRef.current?.contains(event.target)
      ) {
        setDialOpen(false)
      }
    }
    window.addEventListener('pointerdown', closeOnOutsidePointer)
    return () =>
      window.removeEventListener('pointerdown', closeOnOutsidePointer)
  }, [dialOpen])

  return (
    <>
      {/* biome-ignore lint/a11y/useSemanticElements: camera buttons form a labeled control group */}
      <div
        role="group"
        aria-label="Camera controls"
        className="camera-controls-desktop absolute bottom-2 right-2 z-[4] flex rounded-full border bg-card p-0.5 text-card-foreground shadow-md [&_button[data-active=true]]:bg-accent [&_button[data-active=true]]:text-primary"
      >
        <IconButton
          aria-label="Zoom to map"
          title={title('Zoom to map', hotkeyLookup.zoomToMap)}
          onClick={zoom}
        >
          <MdCenterFocusStrong />
        </IconButton>
        <IconButton
          aria-label={lockLabel}
          data-active={locked || undefined}
          title={title(lockLabel, hotkeyLookup.handleToggleIsCameraDisabled)}
          onClick={() => lockCamera(!locked)}
        >
          {locked ? <MdLock /> : <MdLockOpen />}
        </IconButton>
        <IconButton
          aria-label="Reset camera"
          title="Reset camera"
          onClick={() =>
            isBirdsEye ? zoom() : cameraControlsRef.current?.reset(true)
          }
        >
          <MdRestartAlt />
        </IconButton>
        <IconButton
          aria-label={projectionLabel}
          disabled={isBirdsEye}
          data-active={ortho}
          title={title(projectionLabel, hotkeyLookup.handleToggleIsOrthoCam)}
          onClick={() => setOrtho(!ortho)}
        >
          <MdViewInAr />
        </IconButton>
      </div>
      {/* biome-ignore lint/a11y/useSemanticElements: camera buttons form a labeled control group */}
      <div
        ref={dialRef}
        role="group"
        aria-label="Camera controls"
        className="camera-controls-mobile"
        data-open={dialOpen}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && dialOpen) {
            event.stopPropagation()
            closeDial()
            return
          }
          if (
            event.key === 'ArrowDown' ||
            event.key === 'Menu' ||
            event.key === 'ContextMenu' ||
            (event.key === 'F10' && event.shiftKey)
          ) {
            event.preventDefault()
            openDial(true)
          }
        }}
      >
        <div
          id="camera-dial-actions"
          className="camera-dial-actions"
          aria-hidden={!dialOpen}
        >
          {isBirdsEye ? (
            <IconButton
              ref={firstActionRef}
              aria-label="Zoom to map"
              tabIndex={dialOpen ? 0 : -1}
              title={title('Zoom to map', hotkeyLookup.zoomToMap)}
              onClick={() => runDialAction(zoom)}
            >
              <MdCenterFocusStrong />
            </IconButton>
          ) : (
            <IconButton
              ref={firstActionRef}
              aria-label={lockLabel}
              tabIndex={dialOpen ? 0 : -1}
              data-active={locked || undefined}
              className="camera-dial-lock"
              title={lockLabel}
              onClick={() => runDialAction(() => lockCamera(!locked))}
            >
              {locked ? <MdLock /> : <MdLockOpen />}
            </IconButton>
          )}
          <IconButton
            aria-label="Reset camera"
            tabIndex={dialOpen ? 0 : -1}
            title="Reset camera"
            onClick={() =>
              runDialAction(() =>
                isBirdsEye ? zoom() : cameraControlsRef.current?.reset(true),
              )
            }
          >
            <MdRestartAlt />
          </IconButton>
          <IconButton
            aria-label={projectionLabel}
            disabled={isBirdsEye}
            tabIndex={dialOpen ? 0 : -1}
            data-active={ortho}
            title={projectionLabel}
            onClick={() => runDialAction(() => setOrtho(!ortho))}
          >
            <MdViewInAr />
          </IconButton>
        </div>
        <IconButton
          ref={triggerRef}
          aria-label={isBirdsEye ? lockLabel : 'Zoom to map'}
          aria-expanded={isBirdsEye ? undefined : dialOpen}
          aria-controls={isBirdsEye ? undefined : 'camera-dial-actions'}
          // its hold fans out the actions
          data-no-touch-tip={isBirdsEye ? undefined : ''}
          data-active={isBirdsEye && locked ? '' : undefined}
          title={
            isBirdsEye
              ? title(lockLabel, hotkeyLookup.handleToggleIsCameraDisabled)
              : title('Zoom to map', hotkeyLookup.zoomToMap)
          }
          className={`camera-dial-trigger${isBirdsEye ? ' camera-dial-lock' : ''}`}
          onPointerDown={(event) => {
            if (isBirdsEye) return
            if (event.button !== 0) return
            longPressTriggered.current = false
            clearHoldTimer()
            holdTimer.current = window.setTimeout(() => {
              longPressTriggered.current = true
              openDial()
              triggerHaptic(
                'cameraActions',
                useBoundStore.getState().isVibrationEnabled,
              )
            }, 400)
          }}
          onPointerUp={isBirdsEye ? undefined : clearHoldTimer}
          onPointerLeave={isBirdsEye ? undefined : clearHoldTimer}
          onPointerCancel={() => {
            if (isBirdsEye) return
            clearHoldTimer()
            longPressTriggered.current = false
          }}
          onContextMenu={(event) => {
            if (isBirdsEye) return
            event.preventDefault()
            clearHoldTimer()
            openDial(true)
          }}
          onClick={() => {
            if (isBirdsEye) {
              lockCamera(!locked)
              return
            }
            if (longPressTriggered.current) {
              longPressTriggered.current = false
              return
            }
            zoom()
          }}
        >
          {isBirdsEye ? (
            locked ? (
              <MdLock />
            ) : (
              <MdLockOpen />
            )
          ) : (
            <MdCenterFocusStrong />
          )}
        </IconButton>
        {locked && !isBirdsEye && (
          <IconButton
            aria-label="Unlock camera"
            className="camera-dial-lock camera-dial-status"
            data-active
            title="Unlock camera"
            onClick={() => lockCamera(false)}
          >
            <MdLock />
          </IconButton>
        )}
        <IconButton
          aria-label={dialOpen ? 'Close camera actions' : 'Open camera actions'}
          title={dialOpen ? 'Close camera actions' : 'More camera actions'}
          aria-expanded={dialOpen}
          aria-controls="camera-dial-actions"
          className="camera-dial-arrow"
          onClick={() => {
            if (dialOpen) closeDial()
            else openDial(true)
          }}
        >
          <MdExpandLess />
        </IconButton>
      </div>
    </>
  )
}
