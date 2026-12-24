/**
 * Reads a loaded piece model into a list of colored triangles, for the mini
 * models (docs/icon-studio.md). Runs in the icon studio, which never ships.
 */
import {
  Box3,
  type BufferAttribute,
  Color,
  DoubleSide,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
  RepeatWrapping,
  MirroredRepeatWrapping,
  SRGBColorSpace,
  type Texture,
  Vector2,
  Vector3,
} from 'three'
import type { Source, Triangle } from './miniMesh'

/** Points inside a triangle where its texture is read, as two weights. */
const SAMPLES = [
  [1 / 3, 1 / 3],
  [0.6, 0.2],
  [0.2, 0.6],
  [0.2, 0.2],
  [0.45, 0.45],
  [0.1, 0.45],
  [0.45, 0.1],
] as const

type Pixels = { data: Uint8ClampedArray; width: number; height: number }
const pixelCache = new WeakMap<object, Pixels>()

function pixelsOf(texture: Texture): Pixels | undefined {
  const image = texture.image as ImageBitmap | undefined
  if (!image?.width) return undefined
  let pixels = pixelCache.get(image)
  if (!pixels) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.min(image.width, 512)
    canvas.height = Math.min(image.height, 512)
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) return undefined
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    pixels = context.getImageData(0, 0, canvas.width, canvas.height)
    pixelCache.set(image, pixels)
  }
  return pixels
}

function wrap(value: number, mode: number) {
  if (mode === RepeatWrapping) return value - Math.floor(value)
  if (mode === MirroredRepeatWrapping) {
    return 1 - Math.abs((((value % 2) + 2) % 2) - 1)
  }
  return Math.min(1, Math.max(0, value))
}

/** The texture at a UV point, as linear color and alpha. */
function sample(texture: Texture, pixels: Pixels, uv: Vector2) {
  const { data, width, height } = pixels
  const u = wrap(uv.x, texture.wrapS)
  const vv = wrap(uv.y, texture.wrapT)
  const v = texture.flipY ? 1 - vv : vv
  const x = Math.min(width - 1, Math.floor(u * width))
  const y = Math.min(height - 1, Math.floor(v * height))
  const i = (y * width + x) * 4
  const color = new Color().setRGB(
    data[i] / 255,
    data[i + 1] / 255,
    data[i + 2] / 255,
    SRGBColorSpace,
  )
  return { color, alpha: data[i + 3] / 255 }
}

type Corner = { at: Vector3; uv: Vector2; tint: Color }

const pointsOf = (corners: Corner[]) =>
  corners.map(({ at }) => [at.x, at.y, at.z]) as Triangle['points']

const between = (a: Corner, b: Corner): Corner => ({
  at: a.at.clone().lerp(b.at, 0.5),
  uv: a.uv.clone().lerp(b.uv, 0.5),
  tint: a.tint.clone().lerp(b.tint, 0.5),
})

/** Halves the longest edge until every edge is short enough. */
function split(corners: Corner[], limit: number, depth: number): Corner[][] {
  const lengths = corners.map((c, i) =>
    c.at.distanceTo(corners[(i + 1) % 3].at),
  )
  const i = lengths.indexOf(Math.max(...lengths))
  if (lengths[i] <= limit || depth > 9) return [corners]
  const [a, b, c] = [0, 1, 2].map((k) => corners[(i + k) % 3])
  const middle = between(a, b)
  return [
    ...split([a, middle, c], limit, depth + 1),
    ...split([middle, b, c], limit, depth + 1),
  ]
}

/** One sRGB color for a small triangle, or nothing where it is a hole. */
function colorOf(
  corners: Corner[],
  material: MeshStandardMaterial,
  map: Texture | undefined,
  pixels: Pixels | undefined,
): [number, number, number] | undefined {
  const color = new Color(0, 0, 0)
  if (map && pixels) {
    let weight = 0
    let seen = 0
    for (const [a, b] of SAMPLES) {
      const at = new Vector2()
        .addScaledVector(corners[0].uv, a)
        .addScaledVector(corners[1].uv, b)
        .addScaledVector(corners[2].uv, 1 - a - b)
        .applyMatrix3(map.matrix)
      const texel = sample(map, pixels, at)
      if (material.alphaTest && texel.alpha < material.alphaTest) continue
      color.add(texel.color)
      weight++
      seen += texel.alpha
    }
    // Mostly a hole: a leaf card's empty corner.
    if (!weight || seen / SAMPLES.length < 0.25) return undefined
    color.multiplyScalar(1 / weight)
  } else {
    color.setRGB(1, 1, 1)
  }
  color.multiply(material.color ?? new Color(1, 1, 1))
  const tint = new Color(0, 0, 0)
  for (const corner of corners) tint.add(corner.tint)
  color.multiply(tint.multiplyScalar(1 / 3))
  const srgb = color.getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace)
  return [srgb.r, srgb.g, srgb.b]
}

export function extractTriangles(root: Object3D): Source {
  root.updateWorldMatrix(true, true)
  const size = new Box3().setFromObject(root).getSize(new Vector3())
  const maxEdge = size.length() / 40
  const shape: Triangle[] = []
  let meshes = 0
  const fine: Triangle[] = []
  // The studio hides the roots of the pieces it isn't drawing, so only what is
  // hidden below the root counts.
  const isHidden = (object: Object3D): boolean =>
    object !== root &&
    (!object.visible || (!!object.parent && isHidden(object.parent)))
  root.traverse((object) => {
    const mesh = object as Mesh & Partial<InstancedMesh>
    if (!mesh.isMesh || isHidden(mesh)) return
    const { geometry } = mesh
    meshes++
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material]
    const position = geometry.attributes.position
    const uv = geometry.attributes.uv
    const vertexColor = geometry.attributes.color
    const index = geometry.index
    const corners = index ? index.count : position.count
    const groups =
      Array.isArray(mesh.material) && geometry.groups.length
        ? geometry.groups
        : [{ start: 0, count: corners, materialIndex: 0 }]
    const instances = mesh.isInstancedMesh ? (mesh.count as number) : 1
    const instance = new Matrix4()
    const world = new Matrix4()
    for (let n = 0; n < instances; n++) {
      world.copy(mesh.matrixWorld)
      if (mesh.isInstancedMesh) {
        mesh.getMatrixAt?.(n, instance)
        world.multiply(instance)
      }
      const flipped = world.determinant() < 0
      for (const group of groups) {
        const material = materials[
          group.materialIndex ?? 0
        ] as MeshStandardMaterial
        if (
          !material?.visible ||
          !material.colorWrite ||
          material.opacity < 0.15
        ) {
          continue
        }
        const map = material.map ?? undefined
        const pixels = map && uv ? pixelsOf(map) : undefined
        if (map) map.updateMatrix()
        const end = Math.min(corners, group.start + group.count)
        for (let i = group.start; i + 2 < end; i += 3) {
          const ids = [0, 1, 2].map((k) => (index ? index.getX(i + k) : i + k))
          if (flipped) ids.reverse()
          const corner = (id: number): Corner => ({
            at: new Vector3()
              .fromBufferAttribute(position, id)
              .applyMatrix4(world),
            uv: uv
              ? new Vector2().fromBufferAttribute(uv as BufferAttribute, id)
              : new Vector2(),
            tint:
              vertexColor && material.vertexColors
                ? new Color(
                    vertexColor.getX(id),
                    vertexColor.getY(id),
                    vertexColor.getZ(id),
                  )
                : new Color(1, 1, 1),
          })
          // Small pieces of a large face, so its texture keeps its pattern.
          const whole = ids.map(corner)
          const twoSided = material.side === DoubleSide
          const before = fine.length
          for (const part of split(whole, maxEdge, 0)) {
            const color = colorOf(part, material, map, pixels)
            if (!color) continue
            fine.push({ points: pointsOf(part), color, twoSided })
          }
          if (fine.length > before) {
            const { color } = fine[before]
            shape.push({
              points: pointsOf(whole),
              color,
              twoSided,
              mesh: meshes,
            })
          }
        }
      }
    }
  })
  return { shape, fine }
}
