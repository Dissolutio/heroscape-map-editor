import { useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  DoubleSide,
  FrontSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import useBoundStore from '../../store/store'
import type { GraphicsTier } from '../../local-storage/settings'
import { PIECE_PREVIEW_OPACITY } from '../../utils/constants'
import type { TextureLoadStatus } from '../textures/terrainTextureArrays'
import {
  getLightsAwareModelMaterial,
  LIT_STANDARD_MATERIAL_DEFAULTS,
} from './materials'

export const MODEL_HIGHLIGHT_EMISSIVE = 'yellow'
export const MODEL_HIGHLIGHT_EMISSIVE_INTENSITY = 0.3

export function shouldUseTieredModelTexture(
  tier: GraphicsTier,
  textureLoadStatus: TextureLoadStatus,
  hasBaseColorMap: boolean,
) {
  return tier !== 'low' && textureLoadStatus === 'ready' && hasBaseColorMap
}

export function shouldUseUnlitModelTextureFallback(
  isLightsAndShadowsRender: boolean,
  hasBaseColorMap: boolean,
  isHighlighted: boolean,
  hasTierTexture: boolean,
) {
  return (
    !isLightsAndShadowsRender &&
    hasBaseColorMap &&
    (!isHighlighted || hasTierTexture)
  )
}

export function getTexturedModelPbrProperties(
  tier: GraphicsTier,
  sourceMaterial: Pick<MeshStandardMaterial, 'roughness' | 'roughnessMap'>,
  highRoughness?: number,
) {
  const isHigh = tier === 'high'
  return {
    // The audited model GLBs contain no metalness maps and declare no metallic
    // materials. Do not inherit GLTF's implicit metallicFactor=1 default.
    metalness: 0,
    metalnessMap: null,
    roughness: isHigh ? (highRoughness ?? sourceMaterial.roughness) : 1,
    roughnessMap: isHigh ? sourceMaterial.roughnessMap : null,
  }
}

export function createUnlitTexturedModelPreviewMaterial(
  sourceMaterial: MeshStandardMaterial,
  opacity: number,
  doubleSided = false,
) {
  return new MeshBasicMaterial({
    map: sourceMaterial.map,
    alphaMap: sourceMaterial.alphaMap,
    color: 'white',
    side: doubleSided ? DoubleSide : FrontSide,
    transparent: true,
    opacity,
    alphaTest: sourceMaterial.alphaTest,
  })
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
  const isPreview = pid === undefined
  const useUnlitTexture = shouldUseUnlitModelTextureFallback(
    isLightsAndShadowsRender,
    Boolean(map),
    isHighlighted,
    useTexture,
  )
  const useModelMaterial = isPreview
    ? useTexture
    : useTexture || useUnlitTexture

  const material = useMemo(() => {
    if (!useModelMaterial || !map) return null
    if (isPreview) {
      return createUnlitTexturedModelPreviewMaterial(
        sourceMaterial,
        opacity ?? PIECE_PREVIEW_OPACITY,
        doubleSided,
      )
    }
    const isHigh = tier === 'high'
    const standardMaterial = new MeshStandardMaterial({
      ...LIT_STANDARD_MATERIAL_DEFAULTS,
      map,
      aoMap: isHigh ? sourceMaterial.aoMap : null,
      normalMap: isHigh ? sourceMaterial.normalMap : null,
      ...getTexturedModelPbrProperties(tier, sourceMaterial, highRoughness),
      color: 'white',
      emissive: isHighlighted ? MODEL_HIGHLIGHT_EMISSIVE : 'black',
      emissiveIntensity: isHighlighted ? MODEL_HIGHLIGHT_EMISSIVE_INTENSITY : 0,
      side: doubleSided ? DoubleSide : FrontSide,
      transparent: false,
      opacity: 1,
    })
    const unlitMaterial = getLightsAwareModelMaterial(
      standardMaterial,
      isLightsAndShadowsRender,
      isHighlighted,
    )
    if (unlitMaterial !== standardMaterial) standardMaterial.dispose()
    return unlitMaterial
  }, [
    doubleSided,
    highRoughness,
    isPreview,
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
