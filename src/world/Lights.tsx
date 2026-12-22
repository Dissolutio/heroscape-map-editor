import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { Object3D, type DirectionalLight, type OrthographicCamera } from 'three'
import { getContentBounds } from '../data/contentBounds'
import useBoundStore from '../store/store'
import { isE2EDeterministic } from '../e2e/isE2E'
import {
  getShadowCameraBoundsFromContent,
  getShadowMapSize,
} from '../data/lightingPresets'
import { getAmbientIntensity } from '../data/lookSettings'
import { invalidateShadowMap } from './shadowInvalidation'

export default function Lights() {
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const isBirdsEye = useBoundStore((s) => s.cameraMode === 'birdsEye')
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const hexMap = useBoundStore((s) => s.hexMap)
  const contentBounds = useMemo(
    () => getContentBounds(boardPieces, hexMap.objectiveMarkers),
    [boardPieces, hexMap.objectiveMarkers],
  )

  const lookSettings = useBoundStore((s) => s.lookSettings)

  if (isLightsAndShadowsRender) {
    return (
      <DirectionalSunLight
        contentBounds={contentBounds}
        keyDirection={lookSettings.keyDirection}
        keyColor={lookSettings.keyColor}
        keyIntensity={lookSettings.keyIntensity}
        skyColor={lookSettings.skyColor}
        groundColor={lookSettings.groundColor}
        fillIntensity={lookSettings.fillIntensity}
        castShadow={!isBirdsEye}
      />
    )
  }
  // Lights off: most pieces switch to matcap and ignore lights, but some
  // standard materials don't, so keep the flat fill they had before step 1.
  return (
    <>
      <ambientLight intensity={getAmbientIntensity(lookSettings, false)} />
      <hemisphereLight
        color="#ffffbb"
        groundColor="#080820"
        intensity={lookSettings.hemisphereIntensity}
      />
    </>
  )
}

function DirectionalSunLight({
  contentBounds,
  keyDirection,
  keyColor,
  keyIntensity,
  skyColor,
  groundColor,
  fillIntensity,
  castShadow,
}: {
  contentBounds: ReturnType<typeof getContentBounds>
  keyDirection: readonly [number, number, number]
  keyColor: string
  keyIntensity: number
  skyColor: string
  groundColor: string
  fillIntensity: number
  castShadow: boolean
}) {
  const light = useRef<DirectionalLight>(null)
  const target = useMemo(() => new Object3D(), [])
  const shadowMap = useThree((state) => state.gl.shadowMap)
  const canvas = useThree((state) => state.gl.domElement)
  const bounds = useMemo(
    () => getShadowCameraBoundsFromContent(contentBounds, keyDirection),
    [contentBounds, keyDirection],
  )
  const shadowMapSize = getShadowMapSize(
    typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 768px)').matches,
    typeof navigator !== 'undefined'
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined,
    typeof navigator !== 'undefined'
      ? navigator.hardwareConcurrency
      : undefined,
  )

  useLayoutEffect(() => {
    const directionalLight = light.current
    if (!directionalLight) return
    const camera = directionalLight.shadow.camera as OrthographicCamera
    camera.left = bounds.left
    camera.right = bounds.right
    camera.top = bounds.top
    camera.bottom = bounds.bottom
    camera.near = bounds.near
    camera.far = bounds.far
    camera.updateProjectionMatrix()
    directionalLight.position.set(...bounds.lightPosition)
    target.position.set(...bounds.center)
    invalidateShadowMap(shadowMap)
    if (!isE2EDeterministic) return
    canvas.dataset.shadowCameraBounds = JSON.stringify(bounds)
    return () => {
      delete canvas.dataset.shadowCameraBounds
    }
  }, [bounds, canvas, shadowMap, target])

  return (
    <>
      <directionalLight
        ref={light}
        target={target}
        color={keyColor}
        intensity={keyIntensity}
        castShadow={castShadow}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-bias={-0.0002}
        shadow-normalBias={0.02}
      />
      <primitive object={target} />
      <hemisphereLight
        color={skyColor}
        groundColor={groundColor}
        intensity={fillIntensity}
      />
    </>
  )
}
