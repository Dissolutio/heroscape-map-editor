import { useSceneColors } from '../hooks/useSceneColors'
import useBoundStore from '../store/store'
import { HEXGRID_HEX_APOTHEM, HEXGRID_HEX_RADIUS } from '../utils/constants'
import { LIT_STANDARD_MATERIAL_DEFAULTS } from './models/materials'

export function TableSurfaceMesh({
  width,
  length,
}: {
  width: number
  length: number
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
  return (
    <mesh
      receiveShadow
      rotation={[-Math.PI / 2, 0, 0]}
      position={[
        width ? width / 2 - HEXGRID_HEX_APOTHEM : 0,
        -0.01,
        length ? length / 2 - HEXGRID_HEX_RADIUS : 0,
      ]}
    >
      <planeGeometry args={[2 * width, 2 * length]} />
      <meshStandardMaterial
        {...LIT_STANDARD_MATERIAL_DEFAULTS}
        color={tableColor}
      />
    </mesh>
  )
}
