import {
  ACESFilmicToneMapping,
  type Camera,
  Color,
  DirectionalLight,
  DoubleSide,
  HemisphereLight,
  type InstancedMesh,
  type Material,
  Matrix4,
  type Mesh,
  MeshBasicMaterial,
  type Object3D,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  type Scene,
  Vector3,
  type WebGLRenderer,
} from 'three'
import { MIDDAY_LIGHTING } from '../data/lightingPresets'
import {
  familyLook,
  type IconLook,
  type IconSettings,
  LAND_LOOK,
  pieceLook,
} from './iconSettings'
import {
  cameraAxes,
  directionTo,
  type Extents,
  fitScale,
  frameIcon,
  perspectiveDistance,
  type Shape,
  viewExtents,
} from './iconFraming'
import { alphaOf, composeIcon, type Layer, shrink } from './iconPixels'

/** Pixels drawn per icon pixel in each direction, on top of antialiasing. */
const OVERSAMPLE = 2
/** The WebGL canvas: room for the largest icon the studio draws. */
export const DRAWING_SIZE = 768
export const MAX_ICON_SIZE = DRAWING_SIZE / OVERSAMPLE

/** How far above the ground a surface still darkens it (a hex is 1 wide). */
const CONTACT_HEIGHT = 0.12
/** Shadows are the piece pressed flat; this keeps the order of its layers. */
const FLATNESS = 2e-3

const materialsOf = (mesh: Mesh): Material[] =>
  Array.isArray(mesh.material) ? mesh.material : [mesh.material]

/** Click targets draw nothing; the shadow pass would show them. */
const isDrawn = (mesh: Mesh) =>
  mesh.visible &&
  materialsOf(mesh).some(
    (material) =>
      material.visible && material.colorWrite && material.opacity > 0,
  )

function measure(root: Object3D): Shape {
  root.updateWorldMatrix(true, true)
  const points: number[] = []
  const point = new Vector3()
  const matrix = new Matrix4()
  root.traverse((object) => {
    const mesh = object as Mesh
    if (!mesh.isMesh) return
    if (!isDrawn(mesh)) {
      mesh.visible = false
      return
    }
    const { position } = mesh.geometry.attributes
    const instances = mesh as InstancedMesh
    const count = instances.isInstancedMesh ? instances.count : 1
    for (let instance = 0; instance < count; instance++) {
      matrix.identity()
      if (instances.isInstancedMesh) instances.getMatrixAt(instance, matrix)
      matrix.premultiply(mesh.matrixWorld)
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(matrix)
        points.push(point.x, point.y, point.z)
      }
    }
  })
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < points.length; i++) {
    low[i % 3] = Math.min(low[i % 3], points[i])
    high[i % 3] = Math.max(high[i % 3], points[i])
  }
  return {
    points: Float32Array.from(points),
    center: [
      (low[0] + high[0]) / 2,
      (low[1] + high[1]) / 2,
      (low[2] + high[2]) / 2,
    ],
    radius:
      Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2,
    ground: low[1],
  }
}

/**
 * Draws one piece at a time from a scene that holds them all. The studio's
 * previews and the built files both come from `render`, so they match.
 */
export class IconRenderer {
  private readonly shapes = new Map<string, Shape>()
  private readonly familyFits = new Map<string, number>()
  private readonly key = new DirectionalLight(MIDDAY_LIGHTING.keyColor)
  private readonly fill = new HemisphereLight(
    MIDDAY_LIGHTING.skyColor,
    MIDDAY_LIGHTING.groundColor,
  )
  private readonly shadowMaterial = new MeshBasicMaterial({
    color: 'black',
    side: DoubleSide,
  })
  private readonly readback: CanvasRenderingContext2D

  constructor(
    private readonly gl: WebGLRenderer,
    private readonly scene: Scene,
    private readonly roots: ReadonlyMap<string, Object3D>,
    private readonly families: ReadonlyArray<{ family: string; ids: string[] }>,
  ) {
    const canvas = document.createElement('canvas')
    canvas.width = DRAWING_SIZE
    canvas.height = DRAWING_SIZE
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('This browser has no 2D canvas')
    this.readback = context
    // The map's default look (DEFAULT_LOOK_SETTINGS).
    gl.toneMapping = ACESFilmicToneMapping
    gl.toneMappingExposure = 1
    gl.shadowMap.enabled = true
    gl.shadowMap.type = PCFShadowMap
    gl.localClippingEnabled = true
    gl.setClearColor(new Color('black'), 0)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(2048, 2048)
    this.key.shadow.bias = -0.0005
    this.key.shadow.normalBias = 0.02
    scene.add(this.key, this.key.target, this.fill)
    for (const [id, root] of roots) {
      this.shapes.set(id, measure(root))
      root.matrixAutoUpdate = false
    }
  }

  dispose() {
    this.scene.remove(this.key, this.key.target, this.fill)
    this.key.dispose()
    this.fill.dispose()
    this.shadowMaterial.dispose()
  }

  /** A piece's loaded model, at rest on the origin. */
  root(id: string) {
    const root = this.roots.get(id)
    if (!root) throw new Error(`No model for piece ${id}`)
    return root
  }

  private shape(id: string) {
    const shape = this.shapes.get(id)
    if (!shape?.points.length) throw new Error(`No model for piece ${id}`)
    return shape
  }

  /**
   * The scale at which a family's largest piece fits. It uses the family's
   * look only: tuning one piece must not resize the others.
   */
  private familyFit(settings: IconSettings, family: string) {
    const { camera } = familyLook(settings, family)
    const { turn, tilt, perspective } = camera
    const key = JSON.stringify([family, turn, tilt, perspective])
    let fit = this.familyFits.get(key)
    if (fit === undefined) {
      const ids = this.families.find((entry) => entry.family === family)?.ids
      fit = Math.min(
        ...(ids ?? []).map((id) =>
          fitScale(viewExtents(this.shape(id), camera)),
        ),
      )
      if (this.familyFits.size > 500) this.familyFits.clear()
      this.familyFits.set(key, fit)
    }
    return fit
  }

  /** Changes exactly when this piece's picture would. */
  signature(settings: IconSettings, family: string, id: string) {
    return JSON.stringify([
      pieceLook(settings, family, id),
      this.familyFit(settings, family),
    ])
  }

  render(
    settings: IconSettings,
    family: string,
    id: string,
    size: number,
  ): ImageData {
    return this.renderLook(
      pieceLook(settings, family, id),
      this.familyFit(settings, family),
      id,
      size,
    )
  }

  /** A land tile from above. No saved settings: each fills its icon. */
  renderLand(id: string, size: number): ImageData {
    return this.renderLook(LAND_LOOK, 1, id, size)
  }

  private renderLook(
    look: IconLook,
    familyFit: number,
    id: string,
    size: number,
  ): ImageData {
    const shape = this.shape(id)
    const root = this.roots.get(id) as Object3D
    const frame = frameIcon(
      viewExtents(shape, look.camera),
      familyFit,
      look.camera,
    )
    const camera = createCamera(shape, look.camera, frame)
    // The light turns with the camera, so every icon is lit from one side.
    const light = new Vector3(
      ...directionTo(
        look.camera.turn + look.light.direction,
        look.light.height,
      ),
    )
    this.aimLights(shape, light)
    this.key.intensity = look.light.key
    this.key.shadow.intensity = look.shadow.darkness
    this.fill.intensity = look.light.fill

    for (const [other, object] of this.roots) object.visible = other === id
    const draw = () => this.draw(camera, size)
    this.press(root)
    const piece = draw()
    const empty = new Float32Array(size * size)
    let cast = empty
    let contact = empty
    this.scene.overrideMaterial = this.shadowMaterial
    this.gl.shadowMap.autoUpdate = false
    try {
      if (look.shadow.darkness > 0) {
        this.press(root, shape.ground, light)
        cast = alphaOf(draw())
      }
      if (look.shadow.contact > 0) {
        this.press(root, shape.ground, new Vector3(0, 1, 0))
        this.shadowMaterial.clippingPlanes = [
          new Plane(
            new Vector3(0, -1, 0),
            shape.ground + CONTACT_HEIGHT * FLATNESS,
          ),
        ]
        contact = alphaOf(draw())
      }
    } finally {
      this.shadowMaterial.clippingPlanes = null
      this.scene.overrideMaterial = null
      this.gl.shadowMap.autoUpdate = true
      this.press(root)
    }
    return new ImageData(composeIcon(piece, cast, contact, look), size, size)
  }

  /** Presses a piece flat on the ground, away from a light; or undoes it. */
  private press(root: Object3D, ground = 0, light?: Vector3) {
    if (light) {
      const x = -light.x / light.y
      const z = -light.z / light.y
      // biome-ignore format: a matrix reads best as rows
      root.matrix.set(
        1, x, 0, -x * ground,
        0, FLATNESS, 0, ground * (1 - FLATNESS),
        0, z, 1, -z * ground,
        0, 0, 0, 1,
      )
    } else {
      root.matrix.identity()
    }
    root.updateMatrixWorld(true)
  }

  private aimLights({ center, radius }: Shape, light: Vector3) {
    this.key.target.position.set(...center)
    this.key.position
      .copy(this.key.target.position)
      .addScaledVector(light, radius * 3)
    const { camera } = this.key.shadow
    camera.left = camera.bottom = -radius
    camera.right = camera.top = radius
    camera.near = radius
    camera.far = radius * 5
    camera.updateProjectionMatrix()
    this.key.updateMatrixWorld()
    this.key.target.updateMatrixWorld()
  }

  private draw(camera: Camera, size: number): Layer {
    const width = size * OVERSAMPLE
    this.gl.setViewport(0, 0, width, width)
    this.gl.clear()
    this.gl.render(this.scene, camera)
    this.readback.clearRect(0, 0, width, width)
    // WebGL's viewport starts at the bottom left, the 2D canvas at the top.
    this.readback.drawImage(
      this.gl.domElement,
      0,
      DRAWING_SIZE - width,
      width,
      width,
      0,
      0,
      width,
      width,
    )
    return shrink(
      this.readback.getImageData(0, 0, width, width).data,
      size,
      OVERSAMPLE,
    )
  }
}

/** A camera that shows exactly `frame`, on the plane through the center. */
function createCamera(
  { center, radius }: Shape,
  look: Parameters<typeof viewExtents>[1],
  { left, right, top, bottom }: Extents,
): Camera {
  const axes = cameraAxes(look)
  const back = new Vector3(...axes.back)
  // Far enough back for the longest shadow the light height allows.
  const reach = radius * 15
  const distance = look.perspective ? perspectiveDistance(radius) : reach
  const near = look.perspective ? distance * 0.05 : 0.1
  const far = distance + reach
  const camera = look.perspective
    ? new PerspectiveCamera()
    : new OrthographicCamera()
  const scale = look.perspective ? near / distance : 1
  // Not updateProjectionMatrix: the frame is off-center on purpose.
  const project = look.perspective
    ? 'makePerspective'
    : ('makeOrthographic' as const)
  camera.projectionMatrix[project](
    left * scale,
    right * scale,
    top * scale,
    bottom * scale,
    near,
    far,
  )
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  camera.matrixAutoUpdate = false
  camera.matrix
    .copy(
      new Matrix4().makeBasis(
        new Vector3(...axes.right),
        new Vector3(...axes.up),
        back,
      ),
    )
    .setPosition(new Vector3(...center).addScaledVector(back, distance))
  camera.updateMatrixWorld(true)
  return camera
}
