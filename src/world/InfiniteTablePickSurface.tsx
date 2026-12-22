import type { ThreeEvent } from '@react-three/fiber'
import { useMemo } from 'react'
import {
  DoubleSide,
  Mesh,
  Plane,
  Raycaster,
  Vector3,
  type Intersection,
} from 'three'
import { worldToCube } from '../data/dragMove'
import { findVoidMatAtTableHex } from '../data/voidMat'
import usePieceHoverState from '../hooks/usePieceHoverState'
import useBoundStore from '../store/store'
import type { BoardHex } from '../types'
import { createEmptyBoardHex } from '../utils/hex-gen'
import { getTableHex } from '../data/tableHex'
import { pressPieceForDrag, reportDragTargetHex } from './drag/dragController'

const TABLE_PICK_Y = -0.005
const tablePlane = new Plane(new Vector3(0, 1, 0), -TABLE_PICK_Y)

function raycastTablePlane(
  this: Mesh,
  raycaster: Raycaster,
  intersections: Intersection[],
) {
  const point = raycaster.ray.intersectPlane(tablePlane, new Vector3())
  if (!point) return
  const distance = point.distanceTo(raycaster.ray.origin)
  if (distance < raycaster.near || distance > raycaster.far) return
  intersections.push({ distance, point, object: this })
}

export default function InfiniteTablePickSurface({
  onPointerUpPaintPiece,
  onClickEmptyHex,
}: {
  onPointerUpPaintPiece: (
    event: ThreeEvent<PointerEvent>,
    hex: BoardHex,
  ) => void
  onClickEmptyHex: (event: ThreeEvent<MouseEvent>, hex?: BoardHex) => void
}) {
  const { onPointerEnter, onPointerEnterPID, onPointerOut, onPointerMove } =
    usePieceHoverState()
  const getHexAtPoint = useMemo(
    () => (x: number, z: number) => {
      const state = useBoundStore.getState()
      const coords = worldToCube(x, z)
      return (
        getTableHex(state.hexMap, state.boardHexes, coords) ??
        createEmptyBoardHex(coords)
      )
    },
    [],
  )

  const findVoidMat = (hex: BoardHex) => {
    const { boardPieces, boardHexes } = useBoundStore.getState()
    return findVoidMatAtTableHex(boardPieces, boardHexes, hex)
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a three.js mesh, not a DOM element
    <mesh
      raycast={raycastTablePlane}
      rotation={[-Math.PI / 2, 0, 0]}
      frustumCulled={false}
      onPointerDown={(event: ThreeEvent<PointerEvent>) => {
        const hex = getHexAtPoint(event.point.x, event.point.z)
        const mat = findVoidMat(hex)
        if (mat) pressPieceForDrag(event, mat.uid)
      }}
      onPointerUp={(event: ThreeEvent<PointerEvent>) => {
        onPointerUpPaintPiece(
          event,
          getHexAtPoint(event.point.x, event.point.z),
        )
      }}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        onClickEmptyHex(event, getHexAtPoint(event.point.x, event.point.z))
      }}
      onPointerEnter={(event: ThreeEvent<PointerEvent>) => {
        event.stopPropagation()
        const hex = getHexAtPoint(event.point.x, event.point.z)
        const mat =
          useBoundStore.getState().penMode === 'select'
            ? findVoidMat(hex)
            : undefined
        if (mat) onPointerEnterPID(event, mat.uid)
        else onPointerEnter(event, hex)
      }}
      onPointerOut={(event: ThreeEvent<PointerEvent>) => {
        if (findVoidMat(getHexAtPoint(event.point.x, event.point.z))) {
          useBoundStore.getState().toggleHoveredPieceID('')
        }
        onPointerOut(event)
      }}
      onPointerMove={(event: ThreeEvent<PointerEvent>) => {
        const hex = getHexAtPoint(event.point.x, event.point.z)
        onPointerMove(event, hex)
        if (
          reportDragTargetHex(
            hex,
            undefined,
            { x: event.point.x, z: event.point.z },
            {
              x: event.nativeEvent.clientX,
              y: event.nativeEvent.clientY,
            },
          )
        ) {
          event.stopPropagation()
        }
      }}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        colorWrite={false}
        depthWrite={false}
        side={DoubleSide}
        transparent
        opacity={0}
      />
    </mesh>
  )
}
