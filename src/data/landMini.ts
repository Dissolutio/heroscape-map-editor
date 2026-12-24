/**
 * The mini of a land piece, built here and not in a file: a thick tile with
 * the piece's hexes and its terrain's color, light baked in like the rest.
 */
import { bakedLight, buildMini, MAX_MINI_FACES, type Mini } from './pieceMini'

type Point = readonly [number, number, number]
type Color = [number, number, number]

/** In hex radii: twice a real tile's, so that it reads as a block. */
export const LAND_MINI_THICKNESS = 0.7
/** Up to this many hexes, each top has a darker rim to count them by. */
const RIMMED_HEXES = 12

/** The `#rrggbb` and `rgb(r, g, b)` colors the app's terrain has. */
export function parseColor(color: string): Color | undefined {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color)
  if (hex) return hex.slice(1).map((v) => Number.parseInt(v, 16)) as Color
  const rgb = /^rgb\((\d+),\s*(\d+),\s*(\d+)\)$/.exec(color)
  if (rgb) return rgb.slice(1).map(Number) as Color
  return undefined
}

/**
 * `centers` are the hexes' centers for a hex radius of 1, pointed toward z
 * (footprint() in PieceFootprintPreview.tsx). Undefined for a color that
 * can't be read, so that the icon stays.
 */
export function landMini(
  centers: ReadonlyArray<{ x: number; y: number }>,
  color: string,
  isHalfHeight: boolean,
): Mini | undefined {
  const rgb = parseColor(color)
  if (!rgb || !centers.length) return undefined
  const thickness = LAND_MINI_THICKNESS * (isHalfHeight ? 0.5 : 1)
  const middle = [
    (Math.min(...centers.map((c) => c.x)) +
      Math.max(...centers.map((c) => c.x))) /
      2,
    (Math.min(...centers.map((c) => c.y)) +
      Math.max(...centers.map((c) => c.y))) /
      2,
  ]
  const corner = (hex: number, k: number, size = 1) => {
    const angle = ((30 + 60 * k) * Math.PI) / 180
    return [
      centers[hex].x - middle[0] + Math.cos(angle) * size,
      centers[hex].y - middle[1] + Math.sin(angle) * size,
    ] as const
  }
  // The same scale as the mini files: a radius of 1 around the axis.
  const radius = Math.max(
    ...centers.flatMap((_, hex) =>
      [0, 1, 2, 3, 4, 5].map((k) => Math.hypot(...corner(hex, k))),
    ),
  )
  const vertices: number[] = []
  const ids = new Map<string, number>()
  const corners: number[] = []
  const colors: string[] = []
  const vertex = ([x, y, z]: Point) => {
    const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`
    let id = ids.get(key)
    if (id === undefined) {
      id = vertices.length / 3
      ids.set(key, id)
      vertices.push(x / radius, y / radius, z / radius)
    }
    return id
  }
  const face = (points: Point[], normal: Point, tone = 1) => {
    corners.push(...points.map(vertex))
    const shade = bakedLight(normal) * tone
    const [r, g, b] = rgb.map((v) => Math.min(255, Math.round(v * shade + 8)))
    colors.push(`rgb(${r},${g},${b})`)
  }
  const top = thickness / 2
  const up: Point = [0, 1, 0]
  const hasRims = centers.length <= RIMMED_HEXES
  centers.forEach((center, hex) => {
    // Corners turn clockwise seen from above (x to z), so faces go k+1 first.
    const at = (k: number, size = 1, height = top): Point => {
      const [x, z] = corner(hex, k % 6, size)
      return [x, height, z]
    }
    const inner = hasRims ? 0.86 : 1
    for (let k = 1; k < 5; k++) {
      face([at(0, inner), at(k + 1, inner), at(k, inner)], up)
    }
    for (let k = 0; k < 6; k++) {
      if (hasRims) {
        face([at(k, inner), at(k + 1, inner), at(k + 1)], up, 0.72)
        face([at(k, inner), at(k + 1), at(k)], up, 0.72)
      }
      // A side only where no other hex of the piece stands.
      const angle = ((60 + 60 * k) * Math.PI) / 180
      const [dx, dz] = [Math.cos(angle), Math.sin(angle)]
      const isShared = centers.some(
        (other) =>
          Math.hypot(
            other.x - center.x - dx * Math.sqrt(3),
            other.y - center.y - dz * Math.sqrt(3),
          ) < 0.1,
      )
      if (isShared) continue
      const normal: Point = [dx, 0, dz]
      face([at(k), at(k + 1), at(k + 1, 1, -top)], normal)
      face([at(k), at(k + 1, 1, -top), at(k, 1, -top)], normal)
    }
  })
  if (colors.length > MAX_MINI_FACES * 2) return undefined
  return buildMini(
    Float32Array.from(vertices),
    Uint16Array.from(corners),
    colors,
    0,
  )
}
