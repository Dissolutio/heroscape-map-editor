import type { IconLook } from './iconSettings'

type Vector = readonly [number, number, number]
type Camera = IconLook['camera']

export const dot = (a: Vector, b: Vector) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

const radians = (degrees: number) => (degrees * Math.PI) / 180

/** Unit vector toward a point at this turn (from +z to +x) and height. */
export const directionTo = (turn: number, height: number): Vector => [
  Math.sin(radians(turn)) * Math.cos(radians(height)),
  Math.sin(radians(height)),
  Math.cos(radians(turn)) * Math.cos(radians(height)),
]

/** The camera's own axes: right, up, and back toward the viewer. */
export function cameraAxes({ turn, tilt }: Pick<Camera, 'turn' | 'tilt'>) {
  const back = directionTo(turn, tilt)
  const right: Vector = [Math.cos(radians(turn)), 0, -Math.sin(radians(turn))]
  const up: Vector = [
    back[1] * right[2] - back[2] * right[1],
    back[2] * right[0] - back[0] * right[2],
    back[0] * right[1] - back[1] * right[0],
  ]
  return { right, up, back }
}

/** A piece's points (x, y, z, x, …) and the sphere around them. */
export type Shape = {
  points: Float32Array
  center: Vector
  radius: number
  ground: number
}

export type Extents = {
  left: number
  right: number
  bottom: number
  top: number
}

export const PERSPECTIVE_FOV = 35
export const perspectiveDistance = (radius: number) =>
  (radius / Math.sin(radians(PERSPECTIVE_FOV / 2))) * 1.05

/** The piece's outer edges as seen, on the plane through its center. */
export function viewExtents(
  { points, center, radius }: Shape,
  camera: Camera,
): Extents {
  const { right, up, back } = cameraAxes(camera)
  const distance = perspectiveDistance(radius)
  const extents = {
    left: Infinity,
    right: -Infinity,
    bottom: Infinity,
    top: -Infinity,
  }
  for (let i = 0; i < points.length; i += 3) {
    const point: Vector = [
      points[i] - center[0],
      points[i + 1] - center[1],
      points[i + 2] - center[2],
    ]
    const scale = camera.perspective
      ? distance / (distance - dot(point, back))
      : 1
    const x = dot(point, right) * scale
    const y = dot(point, up) * scale
    if (x < extents.left) extents.left = x
    if (x > extents.right) extents.right = x
    if (y < extents.bottom) extents.bottom = y
    if (y > extents.top) extents.top = y
  }
  return extents
}

/** Empty space on each side: room for the outline and the shadow. */
const MARGIN = 0.05

/** Icon widths per world unit that make a piece just fill the icon. */
export const fitScale = ({ left, right, bottom, top }: Extents) =>
  (1 - 2 * MARGIN) / Math.max(right - left, top - bottom)

/**
 * The part of the view plane the icon shows. `familyFit` is the scale at
 * which the family's largest piece just fits. The more a piece follows it,
 * the more it also stands on the family's shared ground line, not centered.
 */
export function frameIcon(
  extents: Extents,
  familyFit: number,
  camera: Pick<Camera, 'zoom' | 'vertical' | 'familyScale'>,
): Extents {
  const share = camera.familyScale
  const scale =
    fitScale(extents) ** (1 - share) * familyFit ** share * camera.zoom
  const size = 1 / scale
  const centered = (extents.bottom + extents.top - size) / 2
  const grounded = extents.bottom - MARGIN * size
  const bottom =
    centered + (grounded - centered) * share - (camera.vertical / 100) * size
  const left = (extents.left + extents.right - size) / 2
  return { left, right: left + size, bottom, top: bottom + size }
}
