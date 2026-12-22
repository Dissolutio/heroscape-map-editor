import { useSceneColors } from '../hooks/useSceneColors'
import useBoundStore from '../store/store'
import {
  getContentWorldBounds,
  type ContentBounds,
} from '../data/contentBounds'
import { LIT_STANDARD_MATERIAL_DEFAULTS } from './models/materials'

export function TableSurfaceMesh({
  contentBounds,
}: {
  contentBounds: ContentBounds
}) {
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const isHideTableTop = useBoundStore((s) => s.isHideTableTop)
  const isTakingTransparentPicture = useBoundStore(
    (s) =>
      s.isTakingPicture &&
      (s.pictureCaptureOptions?.transparentBackground ??
        s.lookSettings.transparentPictureBackground),
  )
  const { tableColor } = useSceneColors()
  if (
    !isLightsAndShadowsRender ||
    isHideTableTop ||
    isTakingTransparentPicture
  ) {
    return null
  }
  const { min, max } = getContentWorldBounds(contentBounds)
  return (
    <mesh
      receiveShadow
      rotation={[-Math.PI / 2, 0, 0]}
      position={[(min.x + max.x) / 2, -0.01, (min.z + max.z) / 2]}
    >
      <planeGeometry args={[max.x - min.x, max.z - min.z]} />
      <meshStandardMaterial
        {...LIT_STANDARD_MATERIAL_DEFAULTS}
        color={tableColor}
      />
    </mesh>
  )
}
