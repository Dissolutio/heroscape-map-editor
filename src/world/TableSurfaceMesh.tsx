import { useCallback, useEffect, useMemo } from 'react'
import { useSceneColors } from '../hooks/useSceneColors'
import {
  type ContentBounds,
  getContentWorldBounds,
} from '../data/contentBounds'
import useBoundStore from '../store/store'
import { HEXGRID_HEX_APOTHEM, HEXGRID_HEX_RADIUS } from '../utils/constants'
import { LIT_STANDARD_MATERIAL_DEFAULTS } from './models/materials'
import {
  applyTableSurfaceGrain,
  createTableSurfaceGrainTexture,
  TABLE_SURFACE_GRAIN_CACHE_KEY,
} from './tableSurfaceGrain'

const MIN_INFINITE_TABLE = 20

export function TableSurfaceMesh({
  width,
  length,
  contentBounds,
}: {
  width: number
  length: number
  /** Infinite maps only: lays the table under the content instead. */
  contentBounds?: ContentBounds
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
  const grainTexture = useMemo(
    () =>
      isLightsAndShadowsRender && !isHideTableTop && !contentBounds
        ? createTableSurfaceGrainTexture()
        : null,
    [contentBounds, isHideTableTop, isLightsAndShadowsRender],
  )
  const compileGrainShader = useCallback(
    (shader: Parameters<typeof applyTableSurfaceGrain>[0]) => {
      if (grainTexture) applyTableSurfaceGrain(shader, grainTexture)
    },
    [grainTexture],
  )
  useEffect(() => () => grainTexture?.dispose(), [grainTexture])
  if (
    !isLightsAndShadowsRender ||
    isHideTableTop ||
    isTakingTransparentPicture
  ) {
    return null
  }
  const content = contentBounds && getContentWorldBounds(contentBounds)
  const center = content
    ? {
        x: (content.min.x + content.max.x) / 2,
        z: (content.min.z + content.max.z) / 2,
      }
    : {
        x: width ? width / 2 - HEXGRID_HEX_APOTHEM : 0,
        z: length ? length / 2 - HEXGRID_HEX_RADIUS : 0,
      }
  // Twice the map's size, so shadows at its edge still land on the table.
  const size = content
    ? {
        x: 2 * Math.max(MIN_INFINITE_TABLE, content.max.x - content.min.x),
        z: 2 * Math.max(MIN_INFINITE_TABLE, content.max.z - content.min.z),
      }
    : { x: 2 * width, z: 2 * length }
  return (
    <mesh
      receiveShadow
      rotation={[-Math.PI / 2, 0, 0]}
      position={[center.x, -0.01, center.z]}
    >
      <planeGeometry args={[size.x, size.z]} />
      {contentBounds ? (
        <shadowMaterial />
      ) : (
        <meshStandardMaterial
          {...LIT_STANDARD_MATERIAL_DEFAULTS}
          color={tableColor}
          onBeforeCompile={compileGrainShader}
          customProgramCacheKey={() => TABLE_SURFACE_GRAIN_CACHE_KEY}
        />
      )}
    </mesh>
  )
}
