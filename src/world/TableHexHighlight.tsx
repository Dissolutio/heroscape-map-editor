import { HEXGRID_HEX_RADIUS } from '../utils/constants'
import { getBoardHex3DCoords } from '../utils/map-utils'
import type { BoardHex } from '../types'

const ignoreRaycast = () => undefined

/**
 * Lights the empty table hex under the pointer on an infinite map, as
 * EmptyHex does on a fixed-size one: a cue that every hex can be built on.
 */
export function TableHexHighlight({ hex }: { hex: BoardHex }) {
  const { x, z } = getBoardHex3DCoords(hex)
  return (
    <mesh
      position={[x, 0.002, z]}
      rotation={[-Math.PI / 2, 0, 0]}
      raycast={ignoreRaycast}
      userData={{ tableHexHighlight: { q: hex.q, r: hex.r } }}
    >
      <circleGeometry args={[HEXGRID_HEX_RADIUS * 0.97, 6, Math.PI / 6]} />
      <meshBasicMaterial
        color="yellow"
        transparent
        opacity={0.5}
        depthWrite={false}
      />
    </mesh>
  )
}
