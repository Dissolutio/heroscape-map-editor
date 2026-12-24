import type { CameraControls } from '@react-three/drei'
import { Box3, type Object3D, type PerspectiveCamera, Vector3 } from 'three'
import type { OrthographicCamera } from 'three'

/** Angle from straight above that the 3D view first opens at. */
export const FIRST_VIEW_POLAR_ANGLE = Math.acos(1 / Math.sqrt(3))
/** Share of each half of the view the map may fill: the rest is margin. */
const FILL = 0.92

/**
 * Looks at `content` from the front, tilted, with all of it in view. Unlike
 * `fitToBox`, which fits the face seen from straight above, this measures the
 * box as the tilted camera sees it, so no near corner is cut off.
 */
export function fitTiltedView(
  controls: CameraControls,
  content: Box3 | Object3D,
) {
  const box =
    content instanceof Box3 ? content : new Box3().setFromObject(content)
  if (box.isEmpty()) return
  const center = box.getCenter(new Vector3())
  const sin = Math.sin(FIRST_VIEW_POLAR_ANGLE)
  const cos = Math.cos(FIRST_VIEW_POLAR_ANGLE)
  // Each corner as the camera sees it: across, up, and away from the center
  const corners = [box.min.x, box.max.x].flatMap((x) =>
    [box.min.y, box.max.y].flatMap((y) =>
      [box.min.z, box.max.z].map((z) => {
        const dy = y - center.y
        const dz = z - center.z
        return {
          across: Math.abs(x - center.x),
          up: Math.abs(dy * sin - dz * cos),
          away: -dy * cos - dz * sin,
        }
      }),
    ),
  )
  const camera = controls.camera as PerspectiveCamera | OrthographicCamera
  let distance: number
  if ('isOrthographicCamera' in camera) {
    const across = Math.max(...corners.map((c) => c.across))
    const up = Math.max(...corners.map((c) => c.up))
    void controls.zoomTo(
      FILL *
        Math.min(
          (camera.right - camera.left) / (2 * across),
          (camera.top - camera.bottom) / (2 * up),
        ),
      false,
    )
    distance = box.getSize(new Vector3()).length() * 2
  } else {
    const tanUp = Math.tan((camera.getEffectiveFOV() * Math.PI) / 360) * FILL
    const tanAcross = tanUp * camera.aspect
    distance = Math.max(
      ...corners.map(
        (c) => Math.max(c.across / tanAcross, c.up / tanUp) - c.away,
      ),
    )
  }
  void controls.setLookAt(
    center.x,
    center.y + distance * cos,
    center.z + distance * sin,
    center.x,
    center.y,
    center.z,
    false,
  )
  controls.update(0)
}
