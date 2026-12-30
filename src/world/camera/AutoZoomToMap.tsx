import type { CameraControls } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import type React from 'react'
import { useEffect, useRef } from 'react'
import type { Group, Object3DEventMap } from 'three'
import { getInfiniteMapContentBounds } from '../../data/infiniteMap'
import useBoundStore from '../../store/store'
import { getMapBoundsSize, zoomToMap } from '../../utils/camera-utils'
import { getBoardHexesRectangularMapDimensions } from '../../utils/map-utils'
import { createMapSettleTracker } from './mapSettleTracker'

/**
 * Zooms the camera to the map whenever the 3D view mounts (first load, or
 * coming back from the 2D/PDF view) and whenever a different map is loaded.
 *
 * It runs inside the scene and waits for the map to finish building (see
 * mapSettleTracker) instead of guessing with timers, which used to miss on
 * first load because the 3D view loads lazily and can take seconds.
 */
export default function AutoZoomToMap({
  cameraControlsRef,
  mapGroupRef,
  frameRevision,
}: {
  cameraControlsRef: React.RefObject<CameraControls>
  mapGroupRef: React.RefObject<Group<Object3DEventMap>>
  frameRevision: number
}) {
  const mapID = useBoundStore((s) => s.hexMap.id)
  const pendingRef = useRef<ReturnType<typeof createMapSettleTracker> | null>(
    null,
  )
  const hasFramedFreeCamera = useRef(false)
  const firstFreeCameraEntry = useRef(false)

  // Runs on mount, each newly loaded map, and requested reframes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: map/frame re-arm
  useEffect(() => {
    pendingRef.current = createMapSettleTracker(performance.now())
    const opensFree = useBoundStore.getState().cameraMode === 'free'
    hasFramedFreeCamera.current = opensFree
    firstFreeCameraEntry.current = opensFree
  }, [frameRevision, mapID])

  useEffect(
    () =>
      useBoundStore.subscribe((state, previous) => {
        if (
          state.cameraMode !== 'free' ||
          previous.cameraMode === 'free' ||
          hasFramedFreeCamera.current
        ) {
          return
        }
        hasFramedFreeCamera.current = true
        firstFreeCameraEntry.current = true
        pendingRef.current = createMapSettleTracker(performance.now())
      }),
    [],
  )

  useFrame(({ invalidate }) => {
    const tracker = pendingRef.current
    if (!tracker) return
    // keep frames coming while waiting, even in frameloop="demand"
    invalidate()
    const group = mapGroupRef.current
    if (!group || !cameraControlsRef.current) return
    const state = useBoundStore.getState()
    const contentBounds = getInfiniteMapContentBounds(
      state.hexMap,
      state.boardPieces,
    )
    // An empty infinite map has nothing to wait for. Waiting would frame the
    // first pen preview instead, moving the view as the user starts to build.
    if (
      !contentBounds?.empty &&
      tracker.update(getMapBoundsSize(group), performance.now()) !== 'ready'
    ) {
      return
    }
    pendingRef.current = null
    const shouldFrameFirstFreeEntry = firstFreeCameraEntry.current
    firstFreeCameraEntry.current = false
    const { width, length } = getBoardHexesRectangularMapDimensions(
      state.boardHexes,
    )
    zoomToMap(
      mapGroupRef,
      cameraControlsRef,
      width,
      length,
      state.cameraMode === 'birdsEye',
      contentBounds,
      shouldFrameFirstFreeEntry,
    )
  })

  return null
}
