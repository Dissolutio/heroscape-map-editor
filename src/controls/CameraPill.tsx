import { IconButton } from '@/components/ui/button'
import type { CameraControls } from '@react-three/drei'
import type { RefObject } from 'react'
import {
  MdCenterFocusStrong,
  MdLock,
  MdLockOpen,
  MdRestartAlt,
  MdViewInAr,
} from 'react-icons/md'
import type { Group } from 'three'
import useBoundStore from '../store/store'
import { zoomToMap } from '../utils/camera-utils'
import { getBoardHexesRectangularMapDimensions } from '../utils/map-utils'
import { useHotkeyHintVisibility } from '../hooks/useHotkeyHintVisibility'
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
  const lockCamera = useBoundStore((s) => s.toggleIsCameraDisabled)
  const setOrtho = useBoundStore((s) => s.toggleIsOrthoCam)
  const { hotkeyLookup } = useHotkeyConfig()
  const showHotkeyHints = useHotkeyHintVisibility()
  const lockLabel = locked ? 'Unlock camera' : 'Lock camera'
  const projectionLabel = ortho
    ? 'Use perspective camera'
    : 'Use orthographic camera'
  const title = (label: string, key: string) =>
    showHotkeyHints && key ? `${label} (${key.toUpperCase()})` : label
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and legend layout
    <div
      role="group"
      aria-label="Camera controls"
      className="camera-controls-desktop absolute bottom-2 right-2 z-[4] flex rounded-full border bg-card p-0.5 text-card-foreground shadow-md [&_button[data-active=true]]:bg-accent [&_button[data-active=true]]:text-primary"
    >
      <IconButton
        aria-label="Zoom to map"
        title={title('Zoom to map', hotkeyLookup.zoomToMap)}
        onClick={() => {
          const { width, length } = getBoardHexesRectangularMapDimensions(
            useBoundStore.getState().boardHexes,
          )
          zoomToMap(mapGroupRef, cameraControlsRef, width, length)
        }}
      >
        <MdCenterFocusStrong />
      </IconButton>
      <IconButton
        aria-label={lockLabel}
        data-active={locked}
        title={title(lockLabel, hotkeyLookup.handleToggleIsCameraDisabled)}
        onClick={() => lockCamera(!locked)}
      >
        {locked ? <MdLock /> : <MdLockOpen />}
      </IconButton>
      <IconButton
        aria-label="Reset camera"
        title="Reset camera"
        onClick={() => cameraControlsRef.current?.reset(true)}
      >
        <MdRestartAlt />
      </IconButton>
      <IconButton
        aria-label={projectionLabel}
        data-active={ortho}
        title={title(projectionLabel, hotkeyLookup.handleToggleIsOrthoCam)}
        onClick={() => setOrtho(!ortho)}
      >
        <MdViewInAr />
      </IconButton>
    </div>
  )
}
