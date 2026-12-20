import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  DoubleSide,
  FrontSide,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import useBoundStore from '../../store/store'
import type { GraphicsTier } from '../../local-storage/settings'
import { PIECE_PREVIEW_OPACITY } from '../../utils/constants'
import type { TextureLoadStatus } from '../textures/terrainTextureArrays'
import { getLightsAwareModelMaterial } from './materials'

export const MODEL_HIGHLIGHT_EMISSIVE = 'yellow'
export const MODEL_HIGHLIGHT_EMISSIVE_INTENSITY = 0.3

export function shouldUseTieredModelTexture(
  tier: GraphicsTier,
  textureLoadStatus: TextureLoadStatus,
  hasBaseColorMap: boolean,
) {
  return tier !== 'low' && textureLoadStatus === 'ready' && hasBaseColorMap
}

type TexturedModelMaterialOptions = {
  sourceMaterial: MeshStandardMaterial
  tier: GraphicsTier
  textureLoadStatus: TextureLoadStatus
  isHighlighted: boolean
  pid?: string
  highRoughness?: number
  opacity?: number
  repeatTexture?: boolean
  doubleSided?: boolean
}

export function useTexturedModelMaterial({
  sourceMaterial,
  tier,
  textureLoadStatus,
  isHighlighted,
  pid,
  highRoughness,
  opacity,
  repeatTexture = false,
  doubleSided = false,
}: TexturedModelMaterialOptions) {
  const renderer = useThree((state) => state.gl)
  const isLightsAndShadowsRender = useBoundStore(
    (state) => state.isLightsAndShadowsRender,
  )
  const map = sourceMaterial.map
  const useTexture = shouldUseTieredModelTexture(
    tier,
    textureLoadStatus,
    Boolean(map),
  )
  const useUnlitTexture = !isLightsAndShadowsRender && Boolean(map)
  const useModelMaterial = useTexture || useUnlitTexture

  const material = useMemo(() => {
    if (!useModelMaterial || !map) return null
    const isHigh = tier === 'high'
    const standardMaterial = new MeshStandardMaterial({
      map,
      aoMap: isHigh ? sourceMaterial.aoMap : null,
      metalnessMap: isHigh ? sourceMaterial.metalnessMap : null,
      normalMap: isHigh ? sourceMaterial.normalMap : null,
      roughnessMap: isHigh ? sourceMaterial.roughnessMap : null,
      color: 'white',
      emissive: isHighlighted ? MODEL_HIGHLIGHT_EMISSIVE : 'black',
      emissiveIntensity: isHighlighted ? MODEL_HIGHLIGHT_EMISSIVE_INTENSITY : 0,
      metalness: isHigh ? sourceMaterial.metalness : 0,
      roughness: isHigh ? (highRoughness ?? sourceMaterial.roughness) : 1,
      side: doubleSided ? DoubleSide : FrontSide,
      transparent: pid === undefined,
      opacity: pid === undefined ? (opacity ?? PIECE_PREVIEW_OPACITY) : 1,
    })
    if (isLightsAndShadowsRender) return standardMaterial
    const unlitMaterial = getLightsAwareModelMaterial(
      standardMaterial,
      false,
      isHighlighted,
    )
    standardMaterial.dispose()
    return unlitMaterial
  }, [
    doubleSided,
    highRoughness,
    isHighlighted,
    isLightsAndShadowsRender,
    map,
    opacity,
    pid,
    sourceMaterial,
    tier,
    useModelMaterial,
  ])

  useEffect(() => {
    if (!map || !useModelMaterial) return
    map.colorSpace = SRGBColorSpace
    map.anisotropy = renderer.capabilities.getMaxAnisotropy()
    if (repeatTexture) {
      map.wrapS = RepeatWrapping
      map.wrapT = RepeatWrapping
    }
    map.needsUpdate = true
  }, [map, renderer, repeatTexture, useModelMaterial])

  useEffect(
    () => () => {
      material?.dispose()
    },
    [material],
  )

  return material
}
