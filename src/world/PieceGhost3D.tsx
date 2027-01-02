import { useFrame } from '@react-three/fiber'
import { Suspense, useCallback, useEffect, useRef, type ReactNode } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import type { Group, Mesh } from 'three'
import type { BoardHex, BoardPiece } from '../types'
import { HexTerrain, PiecePrefixes, Pieces } from '../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../utils/board-utils'
import { HEXGRID_HEX_HEIGHT, PIECE_PREVIEW_OPACITY } from '../utils/constants'
import { genBoardHexID, getBoardHex3DCoords } from '../utils/map-utils'
import useBoundStore from '../store/store'
import { piecesSoFar } from '../data/pieces'
import { isPortAddonPieceID } from '../data/portPieces'
import { createMaterialCloner } from '../utils/materialClones'
import { LandPieceGhost } from './LandPieceGhost'
import { getLandPieceGhostSupport } from './landPieceGhostSupport'
import { LaurAddonPreview } from './LaurAddonPreview'
import { MapBoardPiece3D } from './MapBoardPiece3D'
import { ModelErrorBoundary } from './ModelErrorBoundary'
import { PieceRotationPresentation } from './PieceRotationPresentation'
import { CastleArchPreview } from './models/CastleArch'
import { CastleBasePreview } from './models/CastleBases'
import { CastleWallPreview } from './models/CastleWalls'

const OPERATION_PREVIEW_OPACITY = 0.35
const ignoreRaycast = () => undefined

type Props = {
  bp: BoardPiece
  kind: 'drag' | 'operation' | 'pen'
  unsupported?: boolean
  opacity?: number
  underHexes?: (BoardHex | undefined)[]
  isShipDeckUnder?: boolean
}

export function PieceGhost3D({
  bp,
  kind,
  unsupported = false,
  opacity: opacityOverride,
  underHexes,
  isShipDeckUnder,
}: Props) {
  const groupRef = useRef<Group>(null)
  const clonerRef = useRef(createMaterialCloner())
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const piece = piecesSoFar[bp.inventoryID]
  const isLand =
    isSolidTerrainHex(piece?.terrain ?? '') ||
    isFluidTerrainHex(piece?.terrain ?? '')
  // Dragged land and Laur add-ons look like the pen's preview; other ghosts
  // are fainter, so the arrow stands out.
  const isSolidGhost =
    kind === 'pen' ||
    (kind === 'drag' && (isLand || isPortAddonPieceID(bp.inventoryID)))
  const opacity =
    opacityOverride ??
    (isSolidGhost ? PIECE_PREVIEW_OPACITY : OPERATION_PREVIEW_OPACITY)
  const supportHex =
    boardHexes[genBoardHexID({ ...bp.pieceCoords, altitude: bp.altitude })]

  useEffect(() => {
    const cloner = clonerRef.current
    return () => cloner.dispose()
  }, [])

  useFrame(() => {
    if (!groupRef.current) return
    const cloner = clonerRef.current
    groupRef.current.traverse((child) => {
      child.castShadow = false
      const mesh = child as Mesh
      if (!mesh.isMesh) return
      if (mesh.raycast !== ignoreRaycast) mesh.raycast = ignoreRaycast
      const current = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]
      if (!current.every(cloner.isClone)) {
        mesh.material = cloner.cloneMaterial(mesh.material)
      }
      const materials = Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material]
      for (const material of materials) {
        if (!material.transparent || material.opacity !== opacity) {
          material.transparent = true
          material.opacity = opacity
          material.needsUpdate = true
        }
      }
    })
  })

  const noop: (e: ThreeEvent<PointerEvent>, hex: BoardHex) => void =
    useCallback((_e, _hex) => undefined, [])

  if (!piece) return null

  let content: ReactNode
  if (isLand) {
    const support = getLandPieceGhostSupport({
      boardHexes,
      boardPieces,
      piece,
      pieceCoords: bp.pieceCoords,
      altitude: bp.altitude,
      rotation: bp.rotation,
    })
    content = (
      <LandPieceGhost
        piece={piece}
        supportHex={{
          ...bp.pieceCoords,
          altitude: bp.altitude,
          terrain: supportHex?.terrain ?? HexTerrain.empty,
        }}
        underHexes={underHexes ?? support.underHexes}
        isShipDeckUnder={isShipDeckUnder ?? support.isShipDeckUnder}
        rotation={bp.rotation}
        isRaycastable={false}
      />
    )
  } else if (isPortAddonPieceID(piece.id)) {
    content = (
      <LaurAddonPreview
        piece={piece}
        coords={bp.pieceCoords}
        altitude={bp.altitude}
        rotation={bp.rotation}
        unsupported={unsupported}
        isRaycastable={false}
      />
    )
  } else if (
    piece.id.includes(PiecePrefixes.castleBase) ||
    piece.id.includes(PiecePrefixes.castleWall) ||
    piece.id.includes(PiecePrefixes.castleArch)
  ) {
    const { x, yBase, z } = getBoardHex3DCoords({
      ...bp.pieceCoords,
      altitude: bp.altitude,
    })
    const rotation = (bp.rotation * -Math.PI) / 3
    const underHex =
      supportHex ??
      ({
        ...bp.pieceCoords,
        altitude: bp.altitude,
        terrain: HexTerrain.empty,
      } as BoardHex)
    if (piece.id.includes(PiecePrefixes.castleBase)) {
      content = (
        <group
          position={[x, yBase + HEXGRID_HEX_HEIGHT, z]}
          rotation={[0, rotation, 0]}
        >
          <CastleBasePreview
            isCastleEnd={piece.id === Pieces.castleBaseEnd}
            isCastleStraight={piece.id === Pieces.castleBaseStraight}
            opacity={opacity}
          />
        </group>
      )
    } else if (piece.id.includes(PiecePrefixes.castleWall)) {
      content = (
        <group
          position={[
            x,
            yBase -
              0.005 +
              HEXGRID_HEX_HEIGHT -
              (underHex.terrain === HexTerrain.castleBase
                ? HEXGRID_HEX_HEIGHT
                : 0),
            z,
          ]}
          rotation={[0, rotation, 0]}
        >
          <CastleWallPreview
            isCastleEnd={piece.id === Pieces.castleWallEnd}
            isCastleStraight={piece.id === Pieces.castleWallStraight}
            isCastleUnder={
              underHex.terrain === HexTerrain.castleWall &&
              !underHex.isObstacleOrigin
            }
            opacity={opacity}
          />
        </group>
      )
    } else {
      content = (
        <group
          position={[x, yBase - 0.005 + HEXGRID_HEX_HEIGHT, z]}
          rotation={[0, rotation, 0]}
        >
          <CastleArchPreview
            isDoor={piece.id === Pieces.castleArch}
            opacity={opacity}
          />
        </group>
      )
    }
  } else {
    content = (
      <MapBoardPiece3D bp={bp} forceVisible onPointerUpPaintPiece={noop} />
    )
  }

  const ghost = (
    <group
      ref={groupRef}
      userData={{
        pieceGhost: { uid: bp.uid, inventoryID: bp.inventoryID, kind },
      }}
    >
      {/* A ghost's model may still be loading. Without this boundary the wait
          reaches the canvas, which remounts the scene: the camera controls
          reset and the drag is lost. */}
      <ModelErrorBoundary
        key={bp.inventoryID}
        name={piecesSoFar[bp.inventoryID]?.title ?? 'a piece'}
      >
        <Suspense fallback={null}>{content}</Suspense>
      </ModelErrorBoundary>
    </group>
  )
  return kind === 'drag' ? (
    ghost
  ) : (
    <PieceRotationPresentation
      targetRotation={bp.rotation}
      pivot={bp.pieceCoords}
    >
      {ghost}
    </PieceRotationPresentation>
  )
}
