import { Instance, Instances } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import React from 'react'
import { Vector3 } from 'three'
import { piecesSoFar } from '../../data/pieces'
import usePieceHoverState from '../../hooks/usePieceHoverState'
import useBoundStore from '../../store/store'
import {
  type BoardHexes,
  type BoardPiece,
  HexTerrain,
  Pieces,
} from '../../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../../utils/board-utils'
import {
  HEXGRID_HEXCAP_FLUID_SCALE,
  HEXGRID_HEX_APOTHEM,
  INSTANCE_LIMIT,
} from '../../utils/constants'
import {
  getBoardHex3DCoords,
  getSurfaceAltitudeByPieceUID,
} from '../../utils/map-utils'
import {
  findPieceHexAt,
  isDragPassThrough,
  isDragging,
  pressPieceForDrag,
  reportDragTargetHex,
} from '../drag/dragController'
import { applyUnlitInstanceHighlight } from './instanceHighlightShader'
import { hexTerrainColor } from '../maphex/hexColors'
import {
  type InstanceRefType,
  getDreiInstanceUIDs,
} from '../maphex/instance-hex'
import {
  getLandHexFluidMaterialClass,
  getLandHexFluidMaterialSettings,
  type LandHexFluidMaterialClass,
  NON_INSTANCED_SUBTERRAIN_PIECES,
} from './landHexInstances'
import { LIT_STANDARD_MATERIAL_DEFAULTS } from './materials'
import { useDisposableGLTF } from './useDisposableGLTF'

type SubterrainSize =
  '1' | '2' | '3' | '4' | '5' | '6' | '6B' | '7' | '7B' | '9' | '24'

const GEOMETRY_FILE_BY_SIZE: Record<SubterrainSize, string> = {
  '1': '/subterrain_1.glb',
  '2': '/subterrain_2.glb',
  '3': '/subterrain_3.glb',
  '4': '/subterrain_4.glb',
  '5': '/subterrain_5.glb',
  '6': '/subterrain_6.glb',
  '6B': '/subterrain_6B.glb',
  '7': '/subterrain_7.glb',
  '7B': '/subterrain_7B.glb',
  '9': '/subterrain_9.glb',
  '24': '/subterrain_24.glb',
}

const GEOMETRY_NODE_BY_SIZE: Record<SubterrainSize, string> = {
  '1': 'Subterrain_1',
  '2': 'Subterrain_2',
  '3': 'Subterrain_3',
  '4': 'Subterrain_4',
  '5': 'Subterrain_5',
  '6': 'Subterrain_6',
  '6B': 'Subterrain-6B',
  '7': 'Subterrain_7',
  '7B': 'Subterrain-7B',
  '9': 'Subterrain-9',
  '24': 'Subterrain_24',
}

export function getSubterrainSize(inventoryID: string): SubterrainSize {
  const regex = /\d+/g
  let size = inventoryID.match(regex)?.[0] ?? '1'
  if (size === '7' && inventoryID === Pieces.wallWalk7) {
    size = '7B'
  }
  if (size === '6' && inventoryID === Pieces.concrete6) {
    size = '6B'
  }
  return (size as SubterrainSize) ?? '1'
}

export type LandSubterrainInstanceDatum = {
  uid: string
  terrain: string
  size: SubterrainSize
  isFluid: boolean
  x: number
  y: number
  z: number
  pieceRotation: number
}

// Mirrors the position/rotation math MapBoardPiece3D.tsx uses for the generic
// (non colorOverride'd) LandSubterrain rendering path.
export function getLandSubterrainInstanceData(
  boardPieces: BoardPiece[],
  boardHexes: BoardHexes,
  viewingLevel: number,
  hiddenPieceUIDs: ReadonlySet<string> = new Set(),
): LandSubterrainInstanceDatum[] {
  const data: LandSubterrainInstanceDatum[] = []
  // Real surface altitude per piece uid (correctly half-level for fluid-on-fluid stacks),
  // instead of assuming every land piece rises exactly one whole level from its support.
  const surfaceByUID = getSurfaceAltitudeByPieceUID(boardHexes)
  for (const bp of boardPieces) {
    if (hiddenPieceUIDs.has(bp.uid)) continue
    const surfaceAltitude = surfaceByUID.get(bp.uid) ?? bp.altitude + 1
    if (surfaceAltitude > viewingLevel) continue
    if (NON_INSTANCED_SUBTERRAIN_PIECES.has(bp.inventoryID)) continue
    const piece = piecesSoFar[bp.inventoryID]
    if (!piece) continue
    const isFluid = isFluidTerrainHex(piece.terrain)
    const isSolid = isSolidTerrainHex(piece.terrain)
    if (!isFluid && !isSolid) continue
    const { x, z, yBaseCap } = getBoardHex3DCoords({
      ...bp.pieceCoords,
      altitude: surfaceAltitude,
    })
    data.push({
      uid: bp.uid,
      terrain: piece.terrain,
      size: getSubterrainSize(bp.inventoryID),
      isFluid,
      x,
      y: yBaseCap,
      z,
      pieceRotation: (bp.rotation * -Math.PI) / 3,
    })
  }
  return data
}

export default function LandSubterrainInstanced({
  data,
}: {
  data: LandSubterrainInstanceDatum[]
}) {
  if (data.length === 0) return null

  const groups = new Map<string, LandSubterrainInstanceDatum[]>()
  for (const item of data) {
    const materialClass = item.isFluid
      ? getLandHexFluidMaterialClass(item.terrain)
      : 'solid'
    const key = `${item.size}_${materialClass}`
    const group = groups.get(key)
    if (group) {
      group.push(item)
    } else {
      groups.set(key, [item])
    }
  }

  return (
    <>
      {Array.from(groups.entries()).map(([key, items]) => (
        <SubterrainSizeGroup
          key={key}
          size={items[0].size}
          fluidMaterialClass={
            items[0].isFluid
              ? getLandHexFluidMaterialClass(items[0].terrain)
              : null
          }
          items={items}
        />
      ))}
    </>
  )
}

function SubterrainSizeGroup({
  size,
  fluidMaterialClass,
  items,
}: {
  size: SubterrainSize
  fluidMaterialClass: LandHexFluidMaterialClass | null
  items: LandSubterrainInstanceDatum[]
}) {
  const ref = React.useRef<InstanceRefType>(null)
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const fluidSettings = fluidMaterialClass
    ? getLandHexFluidMaterialSettings(fluidMaterialClass)
    : { opacity: 1, transparent: false }
  React.useLayoutEffect(() => {
    if (ref.current) {
      ref.current.userData.boxSelectionInstanceUIDs = getDreiInstanceUIDs(
        ref.current,
        items.length,
      )
    }
  }, [items])
  // biome-ignore lint/suspicious/noExplicitAny: <mesh names from Blender>
  const { nodes } = useDisposableGLTF(GEOMETRY_FILE_BY_SIZE[size]) as any
  const geometry = nodes[GEOMETRY_NODE_BY_SIZE[size]]?.geometry

  if (!geometry) return null

  return (
    <Instances
      limit={INSTANCE_LIMIT}
      range={items.length}
      ref={ref}
      frustumCulled={false}
      geometry={geometry}
      receiveShadow={isLightsAndShadowsRender}
      castShadow={isLightsAndShadowsRender}
    >
      {isLightsAndShadowsRender ? (
        <meshStandardMaterial
          {...LIT_STANDARD_MATERIAL_DEFAULTS}
          transparent={fluidSettings.transparent}
          opacity={fluidSettings.opacity}
          onBeforeCompile={applyUnlitInstanceHighlight}
        />
      ) : fluidMaterialClass ? (
        <meshMatcapMaterial
          transparent={fluidSettings.transparent}
          opacity={fluidSettings.opacity}
          onBeforeCompile={applyUnlitInstanceHighlight}
        />
      ) : (
        <meshMatcapMaterial onBeforeCompile={applyUnlitInstanceHighlight} />
      )}
      {items.map((item) => (
        <SubterrainInstance
          key={item.uid}
          item={item}
          isLightsAndShadowsRender={isLightsAndShadowsRender}
        />
      ))}
    </Instances>
  )
}

function SubterrainInstance({
  item,
  isLightsAndShadowsRender,
}: {
  item: LandSubterrainInstanceDatum
  isLightsAndShadowsRender: boolean
}) {
  // biome-ignore lint/suspicious/noExplicitAny: <drei Instance ref type>
  const ref = React.useRef<any>(null)
  const { onPointerEnterPID, onPointerOut } = usePieceHoverState()
  const hoveredPieceID = useBoundStore((s) => s.hoveredPieceID)
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const toggleSelectedPieceID = useBoundStore((s) => s.toggleSelectedPieceID)

  const isDirtSubterrain =
    item.terrain === HexTerrain.grass ||
    item.terrain === HexTerrain.sand ||
    item.terrain === HexTerrain.rock
  const genericSideColor = useBoundStore((s) =>
    item.terrain === HexTerrain.generic
      ? s.genericSolidSideColor
      : item.terrain === HexTerrain.genericFluid
        ? s.genericFluidSideColor
        : null,
  )
  const baseColor = isDirtSubterrain
    ? hexTerrainColor[HexTerrain.dirt]
    : (genericSideColor ??
      hexTerrainColor[item.terrain as keyof typeof hexTerrainColor])
  const isSelected = selectedPieceIDs.includes(item.uid)
  const displayColor = isSelected ? 'yellow' : baseColor

  // Subterrain-6B model is authored off-center from its hex origin (needs rotating with the piece)
  const xOffset = item.size === '6B' ? -2 * HEXGRID_HEX_APOTHEM : 0

  // Effect: position/rotation/scale
  React.useEffect(() => {
    if (!ref.current) return
    const rotatedOffset = new Vector3(xOffset, 0, 0).applyAxisAngle(
      new Vector3(0, 1, 0),
      item.pieceRotation,
    )
    ref.current.position.set(
      item.x + rotatedOffset.x,
      item.y,
      item.z + rotatedOffset.z,
    )
    ref.current.rotation.set(0, item.pieceRotation, 0)
    ref.current.scale.set(1, item.isFluid ? HEXGRID_HEXCAP_FLUID_SCALE : 1, 1)
  }, [item.x, item.y, item.z, item.pieceRotation, item.isFluid, xOffset])

  // Effect: color, reacting to hover/selection changes from anywhere (not just this instance's pointer events)
  React.useEffect(() => {
    if (!ref.current) return
    ref.current.color.set(hoveredPieceID === item.uid ? 'yellow' : displayColor)
  }, [item.uid, hoveredPieceID, displayColor])

  const handlePointerEnter = (e: ThreeEvent<PointerEvent>) => {
    // the pointer sees through a piece being dragged
    if (isDragPassThrough(item.uid)) return
    e.stopPropagation() // prevent this hover from passing through and affecting behind
    onPointerEnterPID(e, item.uid)
    ref?.current?.color?.set?.('yellow')
  }
  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    ref?.current?.color?.set?.(displayColor)
    onPointerOut(e)
  }
  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation() // prevent pass through
    // Early out right clicks(event.button=2), middle mouse clicks(1)
    if (e.button !== 0) return
    toggleSelectedPieceID(item.uid, e.shiftKey || e.ctrlKey || e.metaKey, {
      x: e.point.x,
      z: e.point.z,
    })
  }

  return (
    <Instance
      ref={ref}
      userData={{ boxSelectionPieceUID: item.uid }}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerOut}
      onPointerUp={handlePointerUp}
      onPointerDown={(e: ThreeEvent<PointerEvent>) =>
        pressPieceForDrag(e, item.uid)
      }
      onPointerMove={(e: ThreeEvent<PointerEvent>) =>
        // a tile's side stands for its top in that column
        isDragging() &&
        reportDragTargetHex(
          findPieceHexAt(item.uid, e.point),
          item.uid,
          {
            x: e.point.x,
            z: e.point.z,
          },
          { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY },
        ) &&
        e.stopPropagation()
      }
      frustumCulled={false}
      receiveShadow={isLightsAndShadowsRender}
      castShadow={isLightsAndShadowsRender}
    />
  )
}
