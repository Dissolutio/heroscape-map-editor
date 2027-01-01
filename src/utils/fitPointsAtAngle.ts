import type { CameraControls } from '@react-three/drei'
import { type PerspectiveCamera, Vector3 } from 'three'
import type { OrthographicCamera } from 'three'

/** The free part of the view, from -1 to 1 each way like the camera's own. */
export type ViewArea = {
  left: number
  right: number
  bottom: number
  top: number
}

type Point = { across: number; up: number; away: number }

/**
 * Where the camera has to be, in its own directions, to see every point inside
 * `area`. `tanAcross` and `tanUp` are the lens, for half of the view. Each side
 * of the area gives one limit per point; the two furthest apart set the distance.
 */
export function getPerspectiveFit(
  points: readonly Point[],
  area: ViewArea,
  tanAcross: number,
  tanUp: number,
) {
  const limits = (key: 'across' | 'up', low: number, high: number) => {
    let most = Number.NEGATIVE_INFINITY
    let least = Number.POSITIVE_INFINITY
    for (const point of points) {
      most = Math.max(most, point[key] - high * point.away)
      least = Math.min(least, point[key] - low * point.away)
    }
    return { most, least, low, high }
  }
  const x = limits('across', area.left * tanAcross, area.right * tanAcross)
  const y = limits('up', area.bottom * tanUp, area.top * tanUp)
  const distance = Math.max(
    1,
    (x.most - x.least) / (x.high - x.low),
    (y.most - y.least) / (y.high - y.low),
  )
  const middle = ({ most, least, low, high }: typeof x) =>
    (most - high * distance + (least - low * distance)) / 2
  return { distance, across: middle(x), up: middle(y) }
}

/**
 * Frames the points as tightly as `area` allows and keeps the direction the
 * camera looks in. The library's fitToBox turns it to the box's nearest face.
 */
export function fitPointsAtAngle(
  controls: CameraControls,
  worldPoints: readonly Vector3[],
  area: ViewArea,
) {
  if (!worldPoints.length) return
  const away = controls
    .getTarget(new Vector3())
    .sub(controls.getPosition(new Vector3()))
    .normalize()
  const across = new Vector3().crossVectors(away, controls.camera.up)
  // Straight down, up is no help: the camera's own right side is.
  if (across.lengthSq() < 1e-6)
    across.setFromMatrixColumn(controls.camera.matrixWorld, 0)
  across.normalize()
  const up = new Vector3().crossVectors(across, away)
  const origin = worldPoints[0]
  const points = worldPoints.map((point) => {
    const offset = point.clone().sub(origin)
    return {
      across: offset.dot(across),
      up: offset.dot(up),
      away: offset.dot(away),
    }
  })
  const camera = controls.camera as PerspectiveCamera | OrthographicCamera
  let distance: number
  let shiftAcross: number
  let shiftUp: number
  if ('isOrthographicCamera' in camera) {
    const halfWidth = (camera.right - camera.left) / 2
    const halfHeight = (camera.top - camera.bottom) / 2
    const range = (key: 'across' | 'up') => {
      let min = Number.POSITIVE_INFINITY
      let max = Number.NEGATIVE_INFINITY
      for (const point of points) {
        min = Math.min(min, point[key])
        max = Math.max(max, point[key])
      }
      return { min, max }
    }
    const x = range('across')
    const y = range('up')
    const zoom = Math.min(
      ((area.right - area.left) * halfWidth) / Math.max(1, x.max - x.min),
      ((area.top - area.bottom) * halfHeight) / Math.max(1, y.max - y.min),
    )
    void controls.zoomTo(zoom, true)
    distance = controls.distance
    shiftAcross =
      (x.min + x.max) / 2 - ((area.left + area.right) * halfWidth) / (2 * zoom)
    shiftUp =
      (y.min + y.max) / 2 - ((area.bottom + area.top) * halfHeight) / (2 * zoom)
  } else {
    const tanUp = Math.tan((camera.getEffectiveFOV() * Math.PI) / 360)
    const fit = getPerspectiveFit(points, area, tanUp * camera.aspect, tanUp)
    distance = fit.distance
    shiftAcross = fit.across
    shiftUp = fit.up
  }
  const target = origin
    .clone()
    .addScaledVector(across, shiftAcross)
    .addScaledVector(up, shiftUp)
  const position = target.clone().addScaledVector(away, -distance)
  void controls.setLookAt(
    position.x,
    position.y,
    position.z,
    target.x,
    target.y,
    target.z,
    true,
  )
}
