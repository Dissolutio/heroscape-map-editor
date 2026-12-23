import {
  BufferAttribute,
  Color,
  InstancedMesh,
  InstancedBufferAttribute,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NoBlending,
  NoColorSpace,
  RGBAFormat,
  UnsignedByteType,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type Camera,
  type Material,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from 'three'
import { getDreiInstanceUIDs } from './maphex/instance-hex'
import type {
  ScreenPoint,
  ScreenRectangle,
  ScreenTriangle,
} from './boxSelection'

type UIDList = readonly (string | undefined)[]

function getOwnerUID(object: Object3D): string | undefined {
  let current: Object3D | null = object
  while (current) {
    const uid = current.userData.boardPieceUID
    if (typeof uid === 'string') return uid
    current = current.parent
  }
  return undefined
}

function getInstanceUIDs(mesh: InstancedMesh): UIDList | undefined {
  // Drei keeps its instances in mount order and replaces the mesh's userData
  // whenever that list changes, so the ids are read from the live instances.
  const liveUIDs = getDreiInstanceUIDs(mesh, mesh.count)
  if (liveUIDs.some((uid) => uid !== undefined)) return liveUIDs
  const uids = mesh.userData.boxSelectionInstanceUIDs
  if (!Array.isArray(uids)) return undefined
  return uids as UIDList
}

function isExcludedFromBoxSelection(object: Object3D) {
  let current: Object3D | null = object
  while (current) {
    const userData = current.userData
    if (
      userData.placementGhost ||
      userData.pieceGhost ||
      userData.penPreviewPieceID ||
      userData.boxSelectionIgnore
    ) {
      return true
    }
    current = current.parent
  }
  return false
}

function isObjectVisible(object: Object3D) {
  if (isExcludedFromBoxSelection(object)) return false
  let current: Object3D | null = object
  while (current) {
    if (!current.visible) return false
    current = current.parent
  }
  return true
}

function getMaterials(mesh: Mesh) {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material]
}

function isTriangleMaterialVisible(mesh: Mesh, offset: number) {
  const isSelectableMaterial = (material: Material | undefined) =>
    material?.visible === true && material.colorWrite && material.opacity > 0
  if (!Array.isArray(mesh.material)) {
    return isSelectableMaterial(mesh.material)
  }
  const group = mesh.geometry.groups.find(
    ({ start, count }) => offset >= start && offset + 2 < start + count,
  )
  const materialIndex = group?.materialIndex
  return typeof materialIndex === 'number'
    ? isSelectableMaterial(mesh.material[materialIndex])
    : false
}

function getProjectedBounds(
  mesh: Mesh,
  camera: Camera,
  canvasRect: Pick<DOMRect, 'width' | 'height'>,
  matrix: Matrix4,
): ScreenRectangle | undefined {
  const geometry = mesh.geometry
  if (!geometry.boundingBox) geometry.computeBoundingBox()
  const bounds = geometry.boundingBox
  if (!bounds || bounds.isEmpty()) return undefined

  const min = bounds.min
  const max = bounds.max
  const projected: ScreenPoint[] = []
  const world = new Vector3()
  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) {
        world.set(x, y, z).applyMatrix4(matrix)
        const point = world.clone().project(camera)
        if (point.z < -1 || point.z > 1) continue
        projected.push({
          x: ((point.x + 1) * canvasRect.width) / 2,
          y: ((1 - point.y) * canvasRect.height) / 2,
        })
      }
    }
  }
  if (!projected.length) return undefined
  return {
    left: Math.min(...projected.map(({ x }) => x)),
    top: Math.min(...projected.map(({ y }) => y)),
    right: Math.max(...projected.map(({ x }) => x)),
    bottom: Math.max(...projected.map(({ y }) => y)),
  }
}

function boundsTouch(rectangle: ScreenRectangle, bounds: ScreenRectangle) {
  return (
    bounds.right >= rectangle.left &&
    bounds.left <= rectangle.right &&
    bounds.bottom >= rectangle.top &&
    bounds.top <= rectangle.bottom
  )
}

function getTriangleUIDs(
  mesh: Mesh,
  positionCount: number,
): UIDList | undefined {
  const vertexUIDs = mesh.userData.flatTileVertexUIDs
  return Array.isArray(vertexUIDs) && vertexUIDs.length === positionCount
    ? (vertexUIDs as UIDList)
    : undefined
}

function projectTriangle(
  mesh: Mesh,
  camera: Camera,
  canvasRect: Pick<DOMRect, 'width' | 'height'>,
  matrix: Matrix4,
  vertexIndices: readonly [number, number, number],
): ScreenTriangle | undefined {
  const positions = mesh.geometry.getAttribute('position')
  if (!positions) return undefined
  const points: ScreenPoint[] = []
  const world = new Vector3()
  for (const index of vertexIndices) {
    world.fromBufferAttribute(positions, index).applyMatrix4(matrix)
    const point = world.project(camera)
    if (
      !Number.isFinite(point.x) ||
      !Number.isFinite(point.y) ||
      point.z < -1 ||
      point.z > 1
    ) {
      return undefined
    }
    points.push({
      x: ((point.x + 1) * canvasRect.width) / 2,
      y: ((1 - point.y) * canvasRect.height) / 2,
    })
  }
  return points as unknown as ScreenTriangle
}

function isLandTriangleVisible(
  mesh: Mesh,
  instanceIndex: number,
  vertexIndex: number,
) {
  if (!mesh.userData.landHexRenderer) return true
  const direction = mesh.geometry
    .getAttribute('landDirection')
    ?.getX(vertexIndex)
  const visibility = mesh.geometry
    .getAttribute('landVisibility')
    ?.getX(instanceIndex)
  if (direction === undefined || visibility === undefined) return true
  if (direction < 0) return Math.floor(visibility / 64) % 2 === 1
  const sideMask = visibility % 64
  return Math.floor(sideMask / 2 ** direction) % 2 === 1
}

/**
 * Collects projected triangles from rendered meshes. The bounds check keeps
 * the triangle walk local to objects/instances near the current rectangle.
 */
export function getProjectedPieceTriangles(
  scene: Scene,
  camera: Camera,
  canvasRect: Pick<DOMRect, 'width' | 'height'>,
  selectableUIDs: ReadonlySet<string>,
  rectangle: ScreenRectangle,
): Map<string, ScreenTriangle[]> {
  const trianglesByUID = new Map<string, ScreenTriangle[]>()
  const objectMatrix = new Matrix4()
  const instanceMatrix = new Matrix4()
  const combinedMatrix = new Matrix4()
  camera.updateMatrixWorld()
  scene.updateMatrixWorld(true)

  scene.traverse((object) => {
    if (!(object instanceof Mesh) || !isObjectVisible(object)) return
    if (getMaterials(object).every((material) => !material.visible)) return

    const positions = object.geometry.getAttribute('position')
    if (!positions) return
    const index = object.geometry.getIndex()
    const drawStart = object.geometry.drawRange.start
    const drawCount = object.geometry.drawRange.count
    const vertexCount = index?.count ?? positions.count
    const first = Math.max(0, drawStart)
    const last = Math.min(
      vertexCount,
      Number.isFinite(drawCount) ? first + drawCount : vertexCount,
    )
    const vertexUIDs = getTriangleUIDs(object, positions.count)
    const ownerUID = getOwnerUID(object)
    const instanced = object instanceof InstancedMesh ? object : undefined
    const instanceUIDs = instanced ? getInstanceUIDs(instanced) : undefined
    const instanceCount = instanced?.count ?? 1
    objectMatrix.copy(object.matrixWorld)

    for (
      let instanceIndex = 0;
      instanceIndex < instanceCount;
      instanceIndex += 1
    ) {
      if (instanced) {
        if (instanceUIDs && !instanceUIDs[instanceIndex]) continue
        instanced.getMatrixAt(instanceIndex, instanceMatrix)
        combinedMatrix.multiplyMatrices(objectMatrix, instanceMatrix)
      } else {
        combinedMatrix.copy(objectMatrix)
      }

      const instanceUID = instanceUIDs?.[instanceIndex] ?? ownerUID
      if (instanceUID && !selectableUIDs.has(instanceUID)) continue
      const projectedBounds = getProjectedBounds(
        object,
        camera,
        canvasRect,
        combinedMatrix,
      )
      if (!projectedBounds || !boundsTouch(rectangle, projectedBounds)) continue

      for (let offset = first; offset + 2 < last; offset += 3) {
        if (!isTriangleMaterialVisible(object, offset)) continue
        const vertexIndices = [
          index ? index.getX(offset) : offset,
          index ? index.getX(offset + 1) : offset + 1,
          index ? index.getX(offset + 2) : offset + 2,
        ] as const
        if (
          !vertexIndices.every((vertexIndex) =>
            isLandTriangleVisible(object, instanceIndex, vertexIndex),
          )
        ) {
          continue
        }
        const uid =
          vertexUIDs?.[vertexIndices[0]] ??
          vertexUIDs?.[vertexIndices[1]] ??
          vertexUIDs?.[vertexIndices[2]] ??
          instanceUID
        if (!uid || !selectableUIDs.has(uid)) continue
        const triangle = projectTriangle(
          object,
          camera,
          canvasRect,
          combinedMatrix,
          vertexIndices,
        )
        if (!triangle) continue
        const list = trianglesByUID.get(uid)
        if (list) list.push(triangle)
        else trianglesByUID.set(uid, [triangle])
      }
    }
  })

  return trianglesByUID
}

function setEncodedColor(color: Color, id: number) {
  color.r = ((id >>> 16) & 0xff) / 255
  color.g = ((id >>> 8) & 0xff) / 255
  color.b = (id & 0xff) / 255
}

export type BoxSelectionRenderResources = {
  target: WebGLRenderTarget | null
  material: MeshBasicMaterial
}

export function createBoxSelectionRenderResources(): BoxSelectionRenderResources {
  const material = new MeshBasicMaterial({
    color: 0xffffff,
    vertexColors: true,
    toneMapped: false,
    depthTest: true,
    depthWrite: true,
  })
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <output_fragment>',
      'gl_FragColor = vec4(diffuseColor.rgb, 1.0);',
    )
  }
  material.customProgramCacheKey = () => 'box-selection-piece-ids'
  return { target: null, material }
}

export function disposeBoxSelectionRenderResources(
  resources: BoxSelectionRenderResources,
) {
  resources.target?.dispose()
  resources.material.dispose()
}

/**
 * Renders piece IDs through the scene depth buffer and reads just the active
 * rectangle. Instanced meshes use per-instance owner metadata; normal meshes
 * inherit the nearest boardPieceUID in their group hierarchy.
 */
export function renderVisiblePieceUIDsInRectangle(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  canvasRect: DOMRect,
  rectangle: ScreenRectangle,
  selectableUIDs: ReadonlySet<string>,
  resources: BoxSelectionRenderResources,
): Set<string> {
  const canvas = renderer.domElement
  const width = canvas.width
  const height = canvas.height
  if (!width || !height || !selectableUIDs.size) return new Set()
  const scaleX = width / canvasRect.width
  const scaleY = height / canvasRect.height
  const left = Math.min(
    width - 1,
    Math.max(0, Math.floor(rectangle.left * scaleX)),
  )
  const right = Math.min(
    width,
    Math.max(left + 1, Math.ceil(rectangle.right * scaleX)),
  )
  const bottom = Math.min(
    height - 1,
    Math.max(0, height - Math.ceil(rectangle.bottom * scaleY)),
  )
  const top = Math.min(
    height,
    Math.max(bottom + 1, height - Math.floor(rectangle.top * scaleY)),
  )
  const readWidth = right - left
  const readHeight = top - bottom
  if (!resources.target) {
    resources.target = new WebGLRenderTarget(width, height, {
      format: RGBAFormat,
      type: UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 0,
    })
    resources.target.texture.colorSpace = NoColorSpace
  } else if (
    resources.target.width !== width ||
    resources.target.height !== height
  ) {
    resources.target.setSize(width, height)
  }
  const target = resources.target

  const uidByID = new Map<number, string>()
  const idByUID = new Map<string, number>()
  let nextID = 1
  for (const uid of selectableUIDs) {
    if (nextID > 0xffffff) break
    uidByID.set(nextID, uid)
    idByUID.set(uid, nextID)
    nextID += 1
  }

  const { material } = resources

  const sceneMaterial = scene.overrideMaterial
  const sceneBackground = scene.background
  const oldRenderTarget = renderer.getRenderTarget()
  const oldViewport = renderer.getViewport(new Vector4())
  const oldScissor = renderer.getScissor(new Vector4())
  const oldScissorTest = renderer.getScissorTest()
  const oldClearColor = renderer.getClearColor(new Color())
  const oldClearAlpha = renderer.getClearAlpha()
  const oldAutoClear = renderer.autoClear
  const oldShadowAutoUpdate = renderer.shadowMap.autoUpdate
  const originalObjectCallbacks = new Map<Mesh, Mesh['onBeforeRender']>()
  const originalMaterials = new Map<Mesh, Mesh['material']>()
  const originalVisibility = new Map<Object3D, boolean>()
  const originalInstanceColors = new Map<
    InstancedMesh,
    InstancedMesh['instanceColor']
  >()
  const originalLandColors = new Map<
    Mesh['geometry'],
    { attribute: InstancedBufferAttribute; array: Float32Array }
  >()
  const originalLandModes = new Map<
    Material,
    { mode: unknown; toneMapped: boolean }
  >()
  const originalGeometryColors = new Map<
    Mesh['geometry'],
    ReturnType<Mesh['geometry']['getAttribute']> | undefined
  >()
  const materialsByUID = new Map<string, MeshBasicMaterial>()
  const hiddenMaterial = material.clone()
  hiddenMaterial.visible = false

  const ensureColorAttribute = (mesh: Mesh) => {
    const geometry = mesh.geometry
    if (!originalGeometryColors.has(geometry)) {
      originalGeometryColors.set(geometry, geometry.getAttribute('color'))
      const vertexUIDs = getTriangleUIDs(
        mesh,
        geometry.getAttribute('position')?.count ?? 0,
      )
      const colors = new Float32Array(
        (geometry.getAttribute('position')?.count ?? 0) * 3,
      )
      const ownerUID = getOwnerUID(mesh)
      for (
        let vertexIndex = 0;
        vertexIndex < colors.length / 3;
        vertexIndex += 1
      ) {
        const uid = vertexUIDs?.[vertexIndex] ?? ownerUID
        if (vertexUIDs) {
          const id = uid ? (idByUID.get(uid) ?? 0) : 0
          colors[vertexIndex * 3] = ((id >>> 16) & 0xff) / 255
          colors[vertexIndex * 3 + 1] = ((id >>> 8) & 0xff) / 255
          colors[vertexIndex * 3 + 2] = (id & 0xff) / 255
        } else {
          colors[vertexIndex * 3] = 1
          colors[vertexIndex * 3 + 1] = 1
          colors[vertexIndex * 3 + 2] = 1
        }
      }
      geometry.setAttribute('color', new BufferAttribute(colors, 3))
    }
  }

  scene.traverse((object) => {
    if (isExcludedFromBoxSelection(object)) {
      originalVisibility.set(object, object.visible)
      object.visible = false
      return
    }
    if (!(object instanceof Mesh)) return
    originalVisibility.set(object, object.visible)
    originalMaterials.set(object, object.material)
    const sourceMaterials = getMaterials(object)
    const isLandHexRenderer = object.userData.landHexRenderer === true
    if (sourceMaterials.every((sourceMaterial) => !sourceMaterial.visible)) {
      object.visible = false
    }

    if (isLandHexRenderer) {
      const geometry = object.geometry
      const colorAttribute = geometry.getAttribute(
        'landCapColor',
      ) as InstancedBufferAttribute
      if (!originalLandColors.has(geometry)) {
        originalLandColors.set(geometry, {
          attribute: colorAttribute,
          array: new Float32Array(colorAttribute.array as Float32Array),
        })
      }
      const instanceUIDs = getInstanceUIDs(object as InstancedMesh)
      for (let index = 0; index < (object as InstancedMesh).count; index += 1) {
        const uid = instanceUIDs?.[index]
        const id = uid ? (idByUID.get(uid) ?? 0) : 0
        colorAttribute.setXYZ(
          index,
          ((id >>> 16) & 0xff) / 255,
          ((id >>> 8) & 0xff) / 255,
          (id & 0xff) / 255,
        )
      }
      colorAttribute.needsUpdate = true
      for (const sourceMaterial of sourceMaterials) {
        originalLandModes.set(sourceMaterial, {
          mode: sourceMaterial.userData.boxSelectionMode,
          toneMapped: sourceMaterial.toneMapped,
        })
        sourceMaterial.userData.boxSelectionMode = 1
        sourceMaterial.toneMapped = false
        const shader = sourceMaterial.userData.boxSelectionShader
        if (shader?.uniforms?.uBoxSelectionMode) {
          shader.uniforms.uBoxSelectionMode.value = 1
        } else {
          sourceMaterial.needsUpdate = true
        }
      }
      return
    }

    ensureColorAttribute(object)
    const vertexUIDs = getTriangleUIDs(
      object,
      object.geometry.getAttribute('position')?.count ?? 0,
    )
    const ownerUID = getOwnerUID(object)
    let objectMaterial = material
    if (!(object instanceof InstancedMesh) && !vertexUIDs && ownerUID) {
      objectMaterial = materialsByUID.get(ownerUID) ?? material.clone()
      if (!materialsByUID.has(ownerUID)) {
        setEncodedColor(objectMaterial.color, idByUID.get(ownerUID) ?? 0)
        materialsByUID.set(ownerUID, objectMaterial)
      }
    }
    object.material = Array.isArray(originalMaterials.get(object))
      ? sourceMaterials.map((sourceMaterial) =>
          sourceMaterial.visible ? objectMaterial : hiddenMaterial,
        )
      : objectMaterial
    originalObjectCallbacks.set(object, object.onBeforeRender)
    object.onBeforeRender = (
      _gl,
      _scene,
      _camera,
      _geometry,
      renderMaterial,
      group,
    ) => {
      const currentMaterial = renderMaterial as MeshBasicMaterial
      const sourceMaterial = Array.isArray(originalMaterials.get(object))
        ? (originalMaterials.get(object) as Material[])[
            (group as unknown as { materialIndex?: number } | null | undefined)
              ?.materialIndex ?? 0
          ]
        : (originalMaterials.get(object) as Material)
      currentMaterial.depthTest = sourceMaterial?.depthTest ?? true
      currentMaterial.depthWrite = sourceMaterial?.depthWrite ?? true
      currentMaterial.colorWrite = sourceMaterial?.colorWrite ?? true
      currentMaterial.side = sourceMaterial?.side ?? currentMaterial.side
      currentMaterial.blending = NoBlending
      if (object instanceof InstancedMesh) {
        currentMaterial.color.setRGB(1, 1, 1)
      } else if (
        getTriangleUIDs(
          object,
          object.geometry.getAttribute('position')?.count ?? 0,
        )
      ) {
        currentMaterial.color.setRGB(1, 1, 1)
      }
    }

    if (object instanceof InstancedMesh) {
      originalInstanceColors.set(object, object.instanceColor)
      const instanceUIDs = getInstanceUIDs(object)
      const inheritedUID = getOwnerUID(object)
      const colors = new Float32Array(object.count * 3)
      const color = new Color()
      for (let index = 0; index < object.count; index += 1) {
        const uid = instanceUIDs?.[index] ?? inheritedUID
        setEncodedColor(color, uid ? (idByUID.get(uid) ?? 0) : 0)
        color.toArray(colors, index * 3)
      }
      object.instanceColor = new InstancedBufferAttribute(colors, 3)
    }
  })

  try {
    scene.overrideMaterial = null
    scene.background = null
    renderer.autoClear = false
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(target)
    // WebGLRenderer's viewport/scissor APIs accept logical pixels and apply
    // the renderer pixel ratio internally, while the target and readback use
    // drawing-buffer pixels.
    renderer.setViewport(0, 0, canvasRect.width, canvasRect.height)
    renderer.setScissor(
      left / scaleX,
      bottom / scaleY,
      readWidth / scaleX,
      readHeight / scaleY,
    )
    renderer.setScissorTest(true)
    renderer.setClearColor(0x000000, 0)
    renderer.clear(true, true, true)
    renderer.render(scene, camera)

    const pixels = new Uint8Array(readWidth * readHeight * 4)
    renderer.readRenderTargetPixels(
      target,
      left,
      bottom,
      readWidth,
      readHeight,
      pixels,
    )
    const visibleUIDs = new Set<string>()
    for (let index = 0; index < pixels.length; index += 4) {
      const id =
        (pixels[index] << 16) | (pixels[index + 1] << 8) | pixels[index + 2]
      const uid = uidByID.get(id)
      if (uid) visibleUIDs.add(uid)
    }
    return visibleUIDs
  } finally {
    scene.overrideMaterial = sceneMaterial
    scene.background = sceneBackground
    renderer.setRenderTarget(oldRenderTarget)
    renderer.setViewport(oldViewport)
    renderer.setScissor(oldScissor)
    renderer.setScissorTest(oldScissorTest)
    renderer.setClearColor(oldClearColor, oldClearAlpha)
    renderer.autoClear = oldAutoClear
    renderer.shadowMap.autoUpdate = oldShadowAutoUpdate
    for (const [object, callback] of originalObjectCallbacks) {
      object.onBeforeRender = callback
    }
    for (const [object, sourceMaterial] of originalMaterials) {
      object.material = sourceMaterial
    }
    for (const selectionMaterial of materialsByUID.values()) {
      selectionMaterial.dispose()
    }
    hiddenMaterial.dispose()
    for (const [object, visible] of originalVisibility) {
      object.visible = visible
    }
    for (const [object, instanceColor] of originalInstanceColors) {
      object.instanceColor = instanceColor
    }
    for (const [, { attribute, array }] of originalLandColors) {
      attribute.copyArray(array)
      attribute.needsUpdate = true
    }
    for (const [sourceMaterial, state] of originalLandModes) {
      sourceMaterial.userData.boxSelectionMode = state.mode
      sourceMaterial.toneMapped = state.toneMapped
      const shader = sourceMaterial.userData.boxSelectionShader
      if (shader?.uniforms?.uBoxSelectionMode) {
        shader.uniforms.uBoxSelectionMode.value = state.mode ?? 0
      }
    }
    for (const [geometry, colorAttribute] of originalGeometryColors) {
      if (colorAttribute) geometry.setAttribute('color', colorAttribute)
      else geometry.deleteAttribute('color')
    }
  }
}
