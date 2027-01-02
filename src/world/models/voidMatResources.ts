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

/**
 * Mats lie on the table, so only a hair's breadth toward the camera: this is in
 * units of depth, which grow with distance. At -48 a mat seen from far away was
 * nearer than the land standing on it, and hid it.
 */
const TABLE_OFFSET = {
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
}

/**
 * How a mat's color goes to the screen. 'alone' is the usual way. 'stacked' is
 * for mats that overlap: they don't write depth, so they can't fight over it,
 * and their draw order alone says which is on top. A VoidMatDepth follows.
 */
export type VoidMatDrawing = 'alone' | 'stacked'

const getDrawing = (drawing: VoidMatDrawing) => ({
  ...TABLE_OFFSET,
  depthWrite: drawing === 'alone',
  // The 2D view's faded copies have to leave it alone too.
  userData: { keepsDepthWrite: drawing === 'stacked' },
})

let depthMaterial: MeshBasicMaterial | undefined

/** Draws nothing, but keeps the table, which is drawn later, under the mats. */
export function getVoidMatDepthMaterial() {
  depthMaterial ??= new MeshBasicMaterial({
    side: DoubleSide,
    colorWrite: false,
    ...TABLE_OFFSET,
  })
  return depthMaterial
}

export function getVoidMatMaterial(
  texture: Texture,
  isHighlighted: boolean,
  opacity?: number,
  drawing: VoidMatDrawing = 'alone',
): MeshBasicMaterial {
  let materials = texturedMaterials.get(texture)
  if (!materials) {
    materials = new Map()
    texturedMaterials.set(texture, materials)
  }
  const transparent = opacity !== undefined
  const opacityLevel = opacity ?? 1
  const key = JSON.stringify([
    isHighlighted,
    opacityLevel,
    transparent,
    drawing,
  ])
  let material = materials.get(key)
  if (!material) {
    material = new MeshBasicMaterial({
      map: texture,
      color: isHighlighted ? '#fff59d' : 'white',
      side: DoubleSide,
      transparent,
      opacity: opacityLevel,
      ...getDrawing(drawing),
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
  drawing: VoidMatDrawing = 'alone',
): MeshBasicMaterial {
  const transparent = opacity !== undefined
  const opacityLevel = opacity ?? 1
  const key = JSON.stringify([color, opacityLevel, transparent, drawing])
  let material = fallbackMaterials.get(key)
  if (!material) {
    material = new MeshBasicMaterial({
      color,
      side: DoubleSide,
      transparent,
      opacity: opacityLevel,
      ...getDrawing(drawing),
    })
    fallbackMaterials.set(key, material)
  }
  return material
}
