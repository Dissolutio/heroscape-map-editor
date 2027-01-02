import type { ThreeEvent } from '@react-three/fiber'
import { piecesSoFar } from '../data/pieces'
import usePieceHoverState from '../hooks/usePieceHoverState'
import useBoundStore from '../store/store'
import { HEXGRID_HEX_HEIGHT, HEXGRID_HEX_RADIUS } from '../utils/constants'

const noRaycast = () => null

/**
 * A plain post, as tall as the piece, where its model could not be
 * downloaded. With a piece UID it can be selected like the model.
 */
export function ModelStandIn({
  inventoryID,
  uid,
}: {
  inventoryID: string
  uid?: string
}) {
  const toggleSelectedPieceID = useBoundStore((s) => s.toggleSelectedPieceID)
  const { onPointerEnterPID, onPointerOut } = usePieceHoverState()
  const height =
    Math.max(1, piecesSoFar[inventoryID]?.height ?? 1) * HEXGRID_HEX_HEIGHT
  const handlers = uid
    ? {
        onPointerUp: (e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation() // prevent pass through
          if (e.button !== 0) return
          toggleSelectedPieceID(uid, e.shiftKey || e.ctrlKey || e.metaKey, {
            x: e.point.x,
            z: e.point.z,
          })
        },
        onPointerEnter: (e: ThreeEvent<PointerEvent>) =>
          onPointerEnterPID(e, uid),
        onPointerOut,
      }
    : { raycast: noRaycast }
  return (
    <mesh position={[0, height / 2, 0]} {...handlers}>
      <cylinderGeometry
        args={[HEXGRID_HEX_RADIUS / 2, HEXGRID_HEX_RADIUS / 2, height, 6]}
      />
      <meshMatcapMaterial color="#c8c8c8" transparent opacity={0.9} />
    </mesh>
  )
}
