import * as THREE from 'three'

type BeforeCompileHandler = (
  parameters: THREE.WebGLProgramParametersWithUniforms,
  renderer: THREE.WebGLRenderer,
) => void

interface MaterialConfig {
  color: string
  isLightsAndShadowsRender: boolean
  unlit?: boolean
  preview?: boolean
  side?: THREE.Side
  opacity?: number
  handleBeforeCompile?: BeforeCompileHandler
}

export const MODEL_HIGHLIGHT_COLOR = 'yellow'

/**
 * Neutral, matte defaults for light-responsive surfaces. Textured GLB models
 * apply their audited, tier-specific PBR policy separately.
 */
export const LIT_STANDARD_MATERIAL_DEFAULTS = {
  metalness: 0,
  roughness: 1,
} as const

const materialCache = new Map<string, THREE.Material>()
const callbackIds = new WeakMap<BeforeCompileHandler, number>()
let nextCallbackId = 1

export function clearGlobalMaterialCache(): void {
  for (const material of materialCache.values()) {
    material.dispose()
  }
  materialCache.clear()
}

export function getLightsAwareModelMaterial(
  sourceMaterial: THREE.MeshStandardMaterial,
  isLightsAndShadowsRender: boolean,
  isHighlighted = false,
) {
  if (isLightsAndShadowsRender && !isHighlighted) return sourceMaterial
  return new THREE.MeshBasicMaterial({
    map: sourceMaterial.map,
    alphaMap: sourceMaterial.alphaMap,
    color: isHighlighted ? MODEL_HIGHLIGHT_COLOR : sourceMaterial.color,
    side: sourceMaterial.side,
    transparent: sourceMaterial.transparent,
    opacity: sourceMaterial.opacity,
    alphaTest: sourceMaterial.alphaTest,
  })
}

function getCallbackId(callback?: BeforeCompileHandler): number {
  if (!callback) {
    return 0
  }

  let id = callbackIds.get(callback)
  if (id === undefined) {
    id = nextCallbackId++
    callbackIds.set(callback, id)
  }
  return id
}

export function getSharedMaterial(config: MaterialConfig): THREE.Material {
  const side = config.side ?? THREE.FrontSide
  const opacity = config.opacity ?? 1
  const transparent = config.preview || opacity !== 1
  const materialType =
    config.unlit || config.preview || config.color === MODEL_HIGHLIGHT_COLOR
      ? 'basic'
      : config.isLightsAndShadowsRender
        ? 'standard'
        : 'matcap'
  const key = JSON.stringify([
    config.color,
    materialType,
    side,
    opacity,
    getCallbackId(config.handleBeforeCompile),
  ])
  const cachedMaterial = materialCache.get(key)
  if (cachedMaterial) {
    return cachedMaterial
  }

  const material =
    materialType === 'basic'
      ? new THREE.MeshBasicMaterial({
          color: new THREE.Color(config.color),
          side,
          transparent,
          opacity,
        })
      : materialType === 'standard'
        ? new THREE.MeshStandardMaterial({
            ...LIT_STANDARD_MATERIAL_DEFAULTS,
            color: new THREE.Color(config.color),
            side,
            transparent,
            opacity,
          })
        : new THREE.MeshMatcapMaterial({
            color: new THREE.Color(config.color),
            side,
            transparent,
            opacity,
          })

  if (config.handleBeforeCompile) {
    material.onBeforeCompile = config.handleBeforeCompile
  }
  materialCache.set(key, material)
  return material
}

export const basicModelMaterial = (
  color: string,
  isLightsAndShadowsRender: boolean,
  opacity?: number,
  handleBeforeCompile?: BeforeCompileHandler,
): THREE.Material =>
  getSharedMaterial({
    color,
    isLightsAndShadowsRender,
    preview: opacity !== undefined && opacity !== 1,
    unlit: color === MODEL_HIGHLIGHT_COLOR,
    opacity,
    side: THREE.FrontSide,
    handleBeforeCompile,
  })

export const basicDoubleSideModelMaterial = (
  color: string,
  isLightsAndShadowsRender: boolean,
  opacity?: number,
  handleBeforeCompile?: BeforeCompileHandler,
): THREE.Material =>
  getSharedMaterial({
    color,
    isLightsAndShadowsRender,
    preview: opacity !== undefined && opacity !== 1,
    unlit: color === MODEL_HIGHLIGHT_COLOR,
    opacity,
    side: THREE.DoubleSide,
    handleBeforeCompile,
  })

/**
 * Material for semantic overlays that must keep their color regardless of the
 * scene light toggle (glyph faces and start-zone markers).
 */
export const unlitModelMaterial = (
  color: string,
  opacity?: number,
  handleBeforeCompile?: BeforeCompileHandler,
): THREE.MeshBasicMaterial =>
  getSharedMaterial({
    color,
    isLightsAndShadowsRender: false,
    unlit: true,
    opacity,
    side: THREE.FrontSide,
    handleBeforeCompile,
  }) as THREE.MeshBasicMaterial
