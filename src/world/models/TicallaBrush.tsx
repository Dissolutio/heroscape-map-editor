import type { ThreeEvent } from '@react-three/fiber'
import usePieceHoverState from '../../hooks/usePieceHoverState'
import useBoundStore from '../../store/store'
import { HexTerrain, Pieces } from '../../types'
import { PIECE_PREVIEW_OPACITY } from '../../utils/constants'
import { hexTerrainColor } from '../maphex/hexColors'
import { basicModelMaterial } from './materials'
import SuperfrogJungle, { hasSuperfrogJungleModel } from './SuperfrogJungle'
import { useDisposableGLTF } from './useDisposableGLTF'

export default function JungleBrush({
  pid,
  inventoryID,
}: {
  pid: string
  inventoryID: string
}) {
  const hoveredPieceID = useBoundStore((s) => s.hoveredPieceID)
  const { onPointerEnterPID, onPointerOut } = usePieceHoverState()
  const toggleSelectedPieceID = useBoundStore((s) => s.toggleSelectedPieceID)
  const onPointerUp = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation() // prevent pass through
    // Early out right clicks(event.button=2), middle mouse clicks(1)
    if (event.button !== 0) {
      return
    }
    toggleSelectedPieceID(
      pid,
      event.shiftKey || event.ctrlKey || event.metaKey,
      { x: event.point.x, z: event.point.z },
    )
  }
  const selectedPieceIDs = useBoundStore((s) => s.selectedPieceIDs)
  const isSelected = selectedPieceIDs.includes(pid)
  const isHighlighted = hoveredPieceID === pid || isSelected
  if (hasSuperfrogJungleModel(inventoryID)) {
    return (
      <group
        onPointerUp={(e) => onPointerUp(e)}
        onPointerEnter={(e) => onPointerEnterPID(e, pid)}
        onPointerOut={(e) => onPointerOut(e)}
      >
        <SuperfrogJungle
          pieceID={inventoryID}
          uid={pid}
          isHighlighted={isHighlighted}
        />
      </group>
    )
  }
  if (inventoryID === Pieces.laurBrush10) {
    return (
      <group
        onPointerUp={(e) => onPointerUp(e)}
        onPointerEnter={(e) => onPointerEnterPID(e, pid)}
        onPointerOut={(e) => onPointerOut(e)}
      >
        <LaurBrushPreview isHighlighted={isHighlighted} opacity={1} />
      </group>
    )
  }
  if (inventoryID === Pieces.swampBrush10) {
    return (
      <group
        onPointerUp={(e) => onPointerUp(e)}
        onPointerEnter={(e) => onPointerEnterPID(e, pid)}
        onPointerOut={(e) => onPointerOut(e)}
      >
        <SwampBrushPreview isHighlighted={isHighlighted} opacity={1} />
      </group>
    )
  }
  return (
    <group
      onPointerUp={(e) => onPointerUp(e)}
      onPointerEnter={(e) => onPointerEnterPID(e, pid)}
      onPointerOut={(e) => onPointerOut(e)}
    >
      <TicallaBrushPreview isHighlighted={isHighlighted} opacity={1} />
    </group>
  )
}
export function LaurBrushPreview({
  opacity = 1,
  isHighlighted,
}: {
  opacity?: number
  isHighlighted?: boolean
}) {
  // biome-ignore lint/suspicious/noExplicitAny: <mesh names from Blender>
  const { nodes } = useDisposableGLTF('/laur-jungle.glb') as any
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const colorTriLeaf = isHighlighted ? 'yellow' : hexTerrainColor.laurTriLeaf
  const colorFatLeaf = isHighlighted ? 'yellow' : hexTerrainColor.laurFatLeaf
  const colorTriCactus = isHighlighted
    ? 'yellow'
    : hexTerrainColor.laurTriCactus
  const colorRoundCactus = isHighlighted
    ? 'yellow'
    : hexTerrainColor.laurRoundCactus
  const colorBase = isHighlighted ? 'yellow' : hexTerrainColor[HexTerrain.swamp]
  return (
    <>
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.LaurTriLeaf.geometry}
        // Trileaf is a little counter-clockwise on brush, unlike on palms
        rotation={[0, Math.PI / 6.5, 0]}
        material={basicModelMaterial(
          colorTriLeaf,
          isLightsAndShadowsRender,
          opacity,
        )}
      />
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.LaurFatLeaf.geometry}
        material={basicModelMaterial(
          colorFatLeaf,
          isLightsAndShadowsRender,
          opacity,
        )}
      />
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.LaurTriCactus.geometry}
        // Cacti are closer together on brush than on palm
        rotation={[0, Math.PI / 1.5, 0]}
        material={basicModelMaterial(
          colorTriCactus,
          isLightsAndShadowsRender,
          opacity,
        )}
      />
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.LaurRoundCactus.geometry}
        // Cacti are closer together on brush than on palm
        rotation={[0, -Math.PI / 1.6, 0]}
        material={basicModelMaterial(
          colorRoundCactus,
          isLightsAndShadowsRender,
          opacity,
        )}
      />
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.JungleBase.geometry}
        material={basicModelMaterial(
          colorBase,
          isLightsAndShadowsRender,
          opacity,
        )}
      />
    </>
  )
}
export function SwampBrushPreview({
  opacity = 1,
  isHighlighted,
}: {
  opacity?: number
  isHighlighted?: boolean
}) {
  // biome-ignore lint/suspicious/noExplicitAny: <mesh names from Blender>
  const { nodes } = useDisposableGLTF('/laur-jungle.glb') as any
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const colorTriLeaf = isHighlighted ? 'yellow' : hexTerrainColor.swampTriLeaf
  const colorFatLeaf = isHighlighted ? 'yellow' : hexTerrainColor.swampFatLeaf
  const colorRoundCactus = isHighlighted
    ? 'yellow'
    : hexTerrainColor.swampRoundCactus
  const colorTriCactus = isHighlighted
    ? 'yellow'
    : hexTerrainColor.swampTriCactus
  const colorBase = isHighlighted ? 'yellow' : hexTerrainColor[HexTerrain.swamp]
  return (
    <>
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.LaurTriLeaf.geometry}
        // Trileaf is a little counter-clockwise on brush, unlike on palms
        rotation={[0, Math.PI / 6.5, 0]}
        material={basicModelMaterial(
          colorTriLeaf,
          isLightsAndShadowsRender,
          opacity,
        )}
      />
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.LaurFatLeaf.geometry}
        // Trileaf is a little counter-clockwise on brush, unlike on palms
        rotation={[0, Math.PI / 6.5, 0]}
        material={basicModelMaterial(
          colorFatLeaf,
          isLightsAndShadowsRender,
          opacity,
        )}
      />

      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.LaurTriCactus.geometry}
        // Cacti are closer together on brush than on palm
        rotation={[0, Math.PI / 1.5, 0]}
        material={basicModelMaterial(
          colorTriCactus,
          isLightsAndShadowsRender,
          opacity,
        )}
      />

      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.LaurRoundCactus.geometry}
        // Cacti are closer together on brush than on palm
        rotation={[0, -Math.PI / 1.6, 0]}
        material={basicModelMaterial(
          colorRoundCactus,
          isLightsAndShadowsRender,
          opacity,
        )}
      />

      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.JungleBase.geometry}
        material={basicModelMaterial(
          colorBase,
          isLightsAndShadowsRender,
          opacity,
        )}
      />
    </>
  )
}
export function TicallaBrushPreview({
  opacity = 1,
  isHighlighted,
}: {
  isHighlighted?: boolean
  opacity?: number
}) {
  // biome-ignore lint/suspicious/noExplicitAny: <mesh names from Blender>
  const { nodes } = useDisposableGLTF('/laur-jungle.glb') as any
  const isLightsAndShadowsRender = useBoundStore(
    (s) => s.isLightsAndShadowsRender,
  )
  const colorTriLeaf = isHighlighted ? 'yellow' : hexTerrainColor.ticallaTriLeaf
  const colorNeedleFern = isHighlighted
    ? 'yellow'
    : hexTerrainColor.ticallaNeedleFern
  const colorPineappleFern = isHighlighted
    ? 'yellow'
    : hexTerrainColor.ticallaPineappleFern
  const colorBase = isHighlighted ? 'yellow' : hexTerrainColor[HexTerrain.swamp]
  return (
    <>
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.TicallaTriLeaf.geometry}
        material={basicModelMaterial(
          colorTriLeaf,
          isLightsAndShadowsRender,
          opacity,
        )}
      />
      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.LaurFatLeaf.geometry}
        rotation={[0, Math.PI / 1.6, 0]}
        material={basicModelMaterial(
          colorTriLeaf,
          isLightsAndShadowsRender,
          opacity,
        )}
      />

      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.JungleNeedleFern.geometry}
        material={basicModelMaterial(
          colorNeedleFern,
          isLightsAndShadowsRender,
          opacity,
        )}
      />

      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.TicallaPineappleFern.geometry}
        material={basicModelMaterial(
          colorPineappleFern,
          isLightsAndShadowsRender,
          opacity,
        )}
      />

      <mesh
        receiveShadow={isLightsAndShadowsRender}
        castShadow={isLightsAndShadowsRender}
        geometry={nodes.JungleBase.geometry}
        material={basicModelMaterial(
          colorBase,
          isLightsAndShadowsRender,
          opacity,
        )}
      />
    </>
  )
}
// useGltf.preload('/laur-jungle.glb')
