import type { CubeCoordinate } from '../types'
import {
  HEXGRID_HEX_HEIGHT,
  HEXGRID_HEX_RADIUS,
  HEXGRID_HEXCAP_HEIGHT,
} from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'
import {
  ROTATION_PIVOT_MARKER_MATERIAL,
  ROTATION_PIVOT_MARKER_RENDER_ORDER,
} from './rotationPivotMarkerStyle'

/** The blue ring: a rotation pivot, or the hex where a drag started. */
export function HexRingMarker({
  hex,
}: {
  hex: CubeCoordinate & { altitude: number }
}) {
  const { x, y, z } = getBoardHex3DCoords(hex)
  return (
    <mesh
      position={[x, y - HEXGRID_HEX_HEIGHT + HEXGRID_HEXCAP_HEIGHT + 0.03, z]}
      rotation={[-Math.PI / 2, 0, 0]}
      raycast={() => null}
      renderOrder={ROTATION_PIVOT_MARKER_RENDER_ORDER}
      userData={{ hexRingMarker: true }}
    >
      <ringGeometry
        args={[
          HEXGRID_HEX_RADIUS * 0.72,
          HEXGRID_HEX_RADIUS * 0.82,
          6,
          1,
          Math.PI / 6,
        ]}
      />
      <meshBasicMaterial {...ROTATION_PIVOT_MARKER_MATERIAL} />
    </mesh>
  )
}
