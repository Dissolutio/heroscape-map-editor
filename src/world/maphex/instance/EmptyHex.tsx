import { Instance, Instances } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import React from 'react'
import { findVoidMatAtTableHex } from '../../../data/voidMat'
import usePieceHoverState from '../../../hooks/usePieceHoverState'
import { ReleaseInstanceBuffers } from '../ReleaseInstanceBuffers'
import { useInstanceCapacity } from '../useInstanceCapacity'
import useBoundStore from '../../../store/store'
import { type BoardHex, HexTerrain, SELECT_PEN_MODE } from '../../../types'
import { HEXGRID_EMPTYHEX_HEIGHT } from '../../../utils/constants'
import { getBoardHex3DCoords } from '../../../utils/map-utils'
import {
  pressPieceForDrag,
  reportDragTargetHex,
} from '../../drag/dragController'
import { hexTerrainColor } from '../hexColors'
import { getDreiInstanceUIDs } from '../instance-hex'
import type {
  BoardHexPieceProps,
  CylinderGeometryArgs,
  DreiCapProps,
  InstanceRefType,
} from '../instance-hex'

const baseEmptyCapCylinderArgs: CylinderGeometryArgs = [
  0.999,
  0.997,
  HEXGRID_EMPTYHEX_HEIGHT,
  6,
  undefined,
  false,
  undefined,
  undefined,
]
const emptyHexColor = hexTerrainColor[HexTerrain.empty]

const EmptyHexes = ({
  boardHexArr,
  onPointerUp,
  onClick,
}: DreiCapProps & {
  onClick: (event: ThreeEvent<MouseEvent>, boardHex: BoardHex) => void
}) => {
  const ref = React.useRef<InstanceRefType>(null)
  const capacity = useInstanceCapacity(boardHexArr.length)
  React.useLayoutEffect(() => {
    if (ref.current) {
      ref.current.userData.boxSelectionInstanceUIDs = getDreiInstanceUIDs(
        ref.current,
        boardHexArr.length,
      )
    }
  }, [boardHexArr])
  if (boardHexArr.length === 0) return null
  return (
    <group userData={{ voidMatDragTable: true }}>
      <Instances
        range={boardHexArr.length}
        key={capacity}
        limit={capacity}
        ref={ref}
        frustumCulled={false} // BUG: otherwise they disappear from view at unexpected angless
        castShadow={false}
        receiveShadow={false}
      >
        <ReleaseInstanceBuffers meshRef={ref} />
        <cylinderGeometry args={baseEmptyCapCylinderArgs} />
        <meshBasicMaterial transparent opacity={0.5} />
        {boardHexArr.map((hex) => (
          <EmptyHex
            key={hex.id}
            boardHex={hex}
            onPointerUp={onPointerUp}
            onClick={onClick}
          />
        ))}
      </Instances>
    </group>
  )
}

export default EmptyHexes

const EmptyHex = React.memo(function EmptyHex({
  boardHex,
  onPointerUp,
  onClick,
}: BoardHexPieceProps & {
  onClick: (event: ThreeEvent<MouseEvent>, boardHex: BoardHex) => void
}) {
  // biome-ignore lint/suspicious/noExplicitAny: <Type too weird>
  const ref = React.useRef<any>(null)
  const { onPointerEnter, onPointerEnterPID, onPointerOut, onPointerMove } =
    usePieceHoverState()
  const voidMatAtHex = () => {
    const { boardPieces, boardHexes } = useBoundStore.getState()
    return findVoidMatAtTableHex(boardPieces, boardHexes, boardHex)
  }

  // Effect: Initial color/position
  React.useLayoutEffect(() => {
    const { x, z, y } = getBoardHex3DCoords(boardHex)
    if (ref.current) {
      ref.current?.color?.set?.(emptyHexColor)
      ref.current.position.set(x, y, z)
      ref.current.opacity = 0.5
    }
  }, [boardHex])

  const handleEnter = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation() // prevent this hover from passing through and affecting behind
    // Only the select pen hovers the mat under this hex (to select or drag
    // it). Every other pen hovers the hex itself, so its placement preview
    // shows on top of the mat like on any empty hex.
    const mat =
      useBoundStore.getState().penMode === SELECT_PEN_MODE
        ? voidMatAtHex()
        : undefined
    if (mat) {
      onPointerEnterPID(e, mat.uid)
    } else {
      onPointerEnter(e, boardHex)
    }
    ref?.current?.color?.set?.('yellow')
  }
  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    if (ref.current) {
      ref.current?.color?.set?.(emptyHexColor)
    }
    if (voidMatAtHex()) {
      useBoundStore.getState().toggleHoveredPieceID('')
    }
    onPointerOut(e)
  }
  const handleUp = (e: ThreeEvent<PointerEvent>) => {
    onPointerUp(e, boardHex)
  }

  return (
    <Instance
      ref={ref}
      userData={{ boxSelectionPieceUID: boardHex.boardPieceUID }}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        const mat = voidMatAtHex()
        pressPieceForDrag(e, mat?.uid, boardHex)
      }}
      onPointerUp={handleUp}
      onClick={(e: ThreeEvent<MouseEvent>) => onClick(e, boardHex)}
      onPointerEnter={handleEnter}
      onPointerOut={handleOut}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        onPointerMove(e, boardHex)
        if (
          reportDragTargetHex(
            boardHex,
            undefined,
            {
              x: e.point.x,
              z: e.point.z,
            },
            { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY },
          )
        ) {
          e.stopPropagation()
        }
      }}
      frustumCulled={false}
      receiveShadow={false}
      castShadow={false}
    />
  )
})
