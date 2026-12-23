import type { ThreeEvent } from '@react-three/fiber'
import { useMemo, useRef, useState } from 'react'
import {
  DoubleSide,
  Mesh,
  Plane,
  Raycaster,
  Vector3,
  type Intersection,
} from 'three'
import { worldToCube } from '../data/dragMove'
import { HEXGRID_HEX_HEIGHT } from '../utils/constants'
import { findVoidMatAtTableHex } from '../data/voidMat'
import usePieceHoverState from '../hooks/usePieceHoverState'
import useBoundStore from '../store/store'
import type { BoardHex } from '../types'
import { createEmptyBoardHex } from '../utils/hex-gen'
import { getTableHex } from '../data/tableHex'
import type { BirdsEyeVisibility } from '../data/birdsEyeVisibility'
import {
  isDragging,
  pressPieceForDrag,
  reportDragTargetHex,
} from './drag/dragController'
import { TableHexHighlight } from './TableHexHighlight'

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
  visibilityByUID,
}: {
  onPointerUpPaintPiece: (
    event: ThreeEvent<PointerEvent>,
    hex: BoardHex,
  ) => void
  onClickEmptyHex: (event: ThreeEvent<MouseEvent>, hex?: BoardHex) => void
  visibilityByUID?: ReadonlyMap<string, BirdsEyeVisibility>
}) {
  const { onPointerEnter, onPointerEnterPID, onPointerOut, onPointerMove } =
    usePieceHoverState()
  const getHexAtPoint = useMemo(
    () => (event: Pick<ThreeEvent<PointerEvent>, 'point' | 'ray'>) => {
      const state = useBoundStore.getState()
      const levelPoint = visibilityByUID
        ? event.ray.intersectPlane(
            new Plane(
              new Vector3(0, 1, 0),
              -state.viewingLevel * HEXGRID_HEX_HEIGHT,
            ),
            new Vector3(),
          )
        : null
      const point = levelPoint ?? event.point
      const coords = worldToCube(point.x, point.z)
      const currentLevelHex = visibilityByUID
        ? Object.values(state.boardHexes)
            .filter(
              (hex) =>
                hex.q === coords.q &&
                hex.r === coords.r &&
                hex.boardPieceUID &&
                visibilityByUID.get(hex.boardPieceUID) === 'current',
            )
            .sort((first, second) => second.altitude - first.altitude)[0]
        : undefined
      return (
        currentLevelHex ??
        getTableHex(state.hexMap, state.boardHexes, coords) ??
        createEmptyBoardHex(coords)
      )
    },
    [visibilityByUID],
  )

  const findVoidMat = (hex: BoardHex) => {
    const { boardPieces, boardHexes } = useBoundStore.getState()
    return findVoidMatAtTableHex(boardPieces, boardHexes, hex)
  }

  const hoveredHexID = useRef<string | null>(null)
  const [litHex, setLitHex] = useState<BoardHex | null>(null)
  /** The table is one mesh, so entering each hex is worked out here. */
  const enterHex = (event: ThreeEvent<PointerEvent>, hex: BoardHex) => {
    hoveredHexID.current = hex.id
    const mat =
      useBoundStore.getState().penMode === 'select'
        ? findVoidMat(hex)
        : undefined
    setLitHex(mat || isDragging() ? null : hex)
    if (mat) onPointerEnterPID(event, mat.uid)
    else onPointerEnter(event, hex)
  }

  return (
    <>
      {litHex && <TableHexHighlight hex={litHex} />}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: a three.js mesh, not a DOM element */}
      <mesh
        raycast={raycastTablePlane}
        rotation={[-Math.PI / 2, 0, 0]}
        frustumCulled={false}
        onPointerDown={(event: ThreeEvent<PointerEvent>) => {
          const hex = getHexAtPoint(event)
          const mat = findVoidMat(hex)
          if (mat) pressPieceForDrag(event, mat.uid)
        }}
        onPointerUp={(event: ThreeEvent<PointerEvent>) => {
          onPointerUpPaintPiece(event, getHexAtPoint(event))
        }}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          onClickEmptyHex(event, getHexAtPoint(event))
        }}
        onPointerEnter={(event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation()
          enterHex(event, getHexAtPoint(event))
        }}
        onPointerOut={(event: ThreeEvent<PointerEvent>) => {
          hoveredHexID.current = null
          setLitHex(null)
          if (findVoidMat(getHexAtPoint(event))) {
            useBoundStore.getState().toggleHoveredPieceID('')
          }
          onPointerOut(event)
        }}
        onPointerMove={(event: ThreeEvent<PointerEvent>) => {
          const hex = getHexAtPoint(event)
          if (isDragging()) {
            // The drag shows its own footprint; hover again once it ends
            hoveredHexID.current = null
            if (litHex) setLitHex(null)
          } else if (hex.id !== hoveredHexID.current) {
            enterHex(event, hex)
          }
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
    </>
  )
}
