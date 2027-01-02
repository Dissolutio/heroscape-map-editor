import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  SRGBColorSpace,
  type Texture,
} from 'three'
import {
  buildVoidMarkerGeometryArrays,
  buildVoidMatGeometryArrays,
} from './voidMatGeometry'

let voidMatGeometry: BufferGeometry | undefined
let voidMarkerGeometry: BufferGeometry | undefined

const configuredTextures = new WeakSet<Texture>()
const texturedMaterials = new WeakMap<Texture, Map<string, MeshBasicMaterial>>()
const fallbackMaterials = new Map<string, MeshBasicMaterial>()

function createGeometry(isMarker: boolean) {
  const { positions, uvs, indices } = isMarker
    ? buildVoidMarkerGeometryArrays()
    : buildVoidMatGeometryArrays()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

export function getVoidMatGeometry(isMarker = false): BufferGeometry {
  if (isMarker) {
    voidMarkerGeometry ??= createGeometry(true)
    return voidMarkerGeometry
  }
  voidMatGeometry ??= createGeometry(false)
  return voidMatGeometry
}

export function configureVoidMatTexture(texture: Texture): void {
  if (configuredTextures.has(texture)) {
    return
  }
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  texture.needsUpdate = true
  configuredTextures.add(texture)
}

/** The preview of a mat being placed goes over every mat that is there. */
export const VOID_MAT_PREVIEW_LAYER = 40
const MAX_LAYER = VOID_MAT_PREVIEW_LAYER - 1

const clampLayer = (layer: number) =>
  layer === VOID_MAT_PREVIEW_LAYER ? layer : Math.min(layer, MAX_LAYER)

/** What tells two layers apart up close: a step in height too small to see. */
export const getVoidMatLayerHeight = (layer: number) =>
  clampLayer(layer) * 0.0004

/**
 * What tells them apart from far away, where that height is less than the depth
 * buffer can hold: a step in the buffer's own smallest unit.
 */
export const getVoidMatLayerOffset = (layer: number) => ({
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -6 * (clampLayer(layer) + 1),
})

export function getVoidMatMaterial(
  texture: Texture,
  isHighlighted: boolean,
  opacity?: number,
  layer = 0,
): MeshBasicMaterial {
  let materials = texturedMaterials.get(texture)
  if (!materials) {
    materials = new Map()
    texturedMaterials.set(texture, materials)
  }
  const transparent = opacity !== undefined
  const opacityLevel = opacity ?? 1
  const key = JSON.stringify([isHighlighted, opacityLevel, transparent, layer])
  let material = materials.get(key)
  if (!material) {
    material = new MeshBasicMaterial({
      map: texture,
      color: isHighlighted ? '#fff59d' : 'white',
      side: DoubleSide,
      transparent,
      opacity: opacityLevel,
      ...getVoidMatLayerOffset(layer),
    })
    // Keeps the printed stars and hex lines readable under a higher level.
    material.userData.lowerLevelOpacity = 0.82
    materials.set(key, material)
  }
  return material
}

export function getVoidMatFallbackMaterial(
  color: string,
  opacity?: number,
  layer = 0,
): MeshBasicMaterial {
  const transparent = opacity !== undefined
  const opacityLevel = opacity ?? 1
  const key = JSON.stringify([color, opacityLevel, transparent, layer])
  let material = fallbackMaterials.get(key)
  if (!material) {
    material = new MeshBasicMaterial({
      color,
      side: DoubleSide,
      transparent,
      opacity: opacityLevel,
      ...getVoidMatLayerOffset(layer),
    })
    fallbackMaterials.set(key, material)
  }
  return material
}
