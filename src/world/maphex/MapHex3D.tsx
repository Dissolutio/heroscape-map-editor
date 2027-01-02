import type { ThreeEvent } from '@react-three/fiber'
import { memo, Suspense } from 'react'
import { Vector3 } from 'three'
import { useBoardValue } from '../../hooks/useBoardValue'
import useBoundStore from '../../store/store'
import { type BoardHex, HexTerrain, Pieces } from '../../types'
import { isFluidTerrainHex, isSolidTerrainHex } from '../../utils/board-utils'
import {
  HEXGRID_HEXCAP_FLUID_HEIGHT,
  HEXGRID_HEXCAP_FLUID_SCALE,
  HEXGRID_HEX_HEIGHT,
} from '../../utils/constants'
import { getBoardHex3DCoords } from '../../utils/map-utils'
import { pressPieceForDrag, reportDragTargetHex } from '../drag/dragController'
import { reportObjectiveMarkerDragTarget } from '../drag/objectiveMarkerDragController'
import { CastleArch } from '../models/CastleArch'
import CastleBase from '../models/CastleBases'
import { CastleWall } from '../models/CastleWalls'
import { getLandPieceEdgeMask } from '../models/landHexInstances'
import ModelLoader from '../models/ModelLoader'
import ObstacleBase from '../models/ObstacleBase'
import HeightRing, { TopOutlineInterlockHex } from './HeightRing'
import { HexCapHeightTextDisplay } from './HexCapHeightTextDisplay'
import { hexTerrainColor } from './hexColors'
import { shouldShowHeightRing } from './shouldShowHeightRing'
import { BirdsEyeHitTestOnly } from '../birdsEyeAppearance'
import { ModelErrorBoundary } from '../ModelErrorBoundary'
import { ModelStandIn } from '../ModelStandIn'
import { piecesSoFar } from '../../data/pieces'

export const MapHex3D = memo(function MapHex3D({
  boardHex,
  onPointerUpPaintPiece,
  forceVisible,
  hitTestOnly,
  presentationOnly = false,
  fortressTopCovered,
}: {
  boardHex: BoardHex
  onPointerUpPaintPiece: (e: ThreeEvent<PointerEvent>, hex: BoardHex) => void
  forceVisible?: boolean
  hitTestOnly?: boolean
  presentationOnly?: boolean
  fortressTopCovered?: boolean
}) {
  const isTopOutlinedInterlockHexes = useBoundStore(
    (s) => s.isTopOutlinedInterlockHexes,
  )
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const isVisible =
    forceVisible ||
    boardHex.isVerticalClearanceHex ||
    boardHex.altitude <= viewingLevel
  const isTakingPicture = useBoundStore((s) => s.isTakingPicture)
  const { x, y, z, yBase, yBaseCap } = getBoardHex3DCoords(boardHex)
  const isLowGraphicsTier = useBoundStore((s) => s.graphicsTier === 'low')
  const isInfiniteMap = useBoundStore((s) => s.hexMap.shape === 'infinite')
  const isShowGridLines = useBoundStore((s) => s.isShowGridLines)
  const isHeightRingedHex = shouldShowHeightRing(
    boardHex,
    viewingLevel,
    isLowGraphicsTier,
    isTakingPicture,
    isInfiniteMap,
    isShowGridLines,
  )
  const isTopOutlinedInterlockHex =
    isTopOutlinedInterlockHexes && !isTakingPicture

  // Read from the store: the mask depends on the neighbouring hexes.
  const pieceEdgeMask = useBoardValue(
    (boardHexes) =>
      isTopOutlinedInterlockHexes && isSolidTerrainHex(boardHex.terrain)
        ? getLandPieceEdgeMask(boardHex, boardHexes)
        : undefined,
    [boardHex, isTopOutlinedInterlockHexes],
  )

  const inventoryID = boardHex.inventoryID
  const pieceRotation = (boardHex.pieceRotation * -Math.PI) / 3

  const isCastleWallEnd =
    inventoryID === Pieces.castleWallEnd && boardHex.isObstacleOrigin
  const isCastleWallStraight =
    inventoryID === Pieces.castleWallStraight && boardHex.isObstacleOrigin
  const isCastleWallCorner =
    inventoryID === Pieces.castleWallCorner && boardHex.isObstacleOrigin
  const isCastleWall =
    isCastleWallEnd || isCastleWallStraight || isCastleWallCorner
  const isCastleBase = boardHex.terrain === HexTerrain.castleBase
  const isCastleArch =
    inventoryID === Pieces.castleArch || inventoryID === Pieces.castleArchNoDoor

  if (!isVisible) {
    return null
  }
  const failure = {
    name: piecesSoFar[inventoryID]?.title ?? 'a castle piece',
    fallback: (
      <ModelStandIn
        inventoryID={inventoryID}
        uid={presentationOnly ? undefined : boardHex.boardPieceUID}
      />
    ),
  }
  // lets the e2e bridge measure the drawn model (fortressBounds)
  const fortressUserData = { fortressUID: boardHex.boardPieceUID }

  // castle pieces render from their hexes: drag-to-move hooks (press to
  // drag a selected one; while dragging another piece, this is a target)
  const dragHandlers = presentationOnly
    ? {}
    : {
        onPointerDown: (e: ThreeEvent<PointerEvent>) =>
          pressPieceForDrag(e, boardHex.boardPieceUID, boardHex),
        onPointerMove: (e: ThreeEvent<PointerEvent>) => {
          if (reportObjectiveMarkerDragTarget(boardHex, e)) return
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
        },
      }

  const content = (
    <>
      {!presentationOnly && (
        <HexCapHeightTextDisplay
          boardHex={boardHex}
          position={new Vector3(x, y + 0.2, z)}
        />
      )}
      {!presentationOnly && isHeightRingedHex && (
        <HeightRing position={new Vector3(x, y, z)} />
      )}
      {!presentationOnly && isTopOutlinedInterlockHex && (
        <TopOutlineInterlockHex
          position={
            new Vector3(
              x,
              y -
                HEXGRID_HEX_HEIGHT +
                (isFluidTerrainHex(boardHex.terrain)
                  ? HEXGRID_HEXCAP_FLUID_HEIGHT
                  : HEXGRID_HEX_HEIGHT),
              z,
            )
          }
          boardHex={boardHex}
          pieceEdgeMask={pieceEdgeMask}
        />
      )}

      {isCastleBase && (
        <>
          <group
            position={[x, yBase, z]}
            rotation={[0, pieceRotation, 0]}
            userData={fortressUserData}
            {...dragHandlers}
          >
            <ModelErrorBoundary {...failure}>
              <Suspense fallback={<ModelLoader />}>
                <CastleBase
                  boardHex={boardHex}
                  onPointerUp={onPointerUpPaintPiece}
                  topCoveredOverride={fortressTopCovered}
                />
              </Suspense>
            </ModelErrorBoundary>
          </group>
          <ObstacleBase
            x={x}
            y={yBaseCap}
            z={z}
            color={hexTerrainColor[HexTerrain.castleBase]}
          />
        </>
      )}

      {isCastleWall && (
        <>
          <group
            position={[x, yBase - 0.005, z]}
            rotation={[0, pieceRotation, 0]}
            userData={fortressUserData}
            {...dragHandlers}
          >
            <ModelErrorBoundary {...failure}>
              <Suspense fallback={<ModelLoader />}>
                <CastleWall
                  onPointerUp={onPointerUpPaintPiece}
                  boardHex={boardHex}
                  topCoveredOverride={fortressTopCovered}
                />
              </Suspense>
            </ModelErrorBoundary>
          </group>
        </>
      )}

      {isCastleArch && (
        <group
          position={[x, yBase, z]}
          rotation={[0, pieceRotation, 0]}
          userData={fortressUserData}
          {...dragHandlers}
        >
          <ModelErrorBoundary {...failure}>
            <Suspense fallback={<ModelLoader />}>
              <CastleArch
                boardHex={boardHex}
                onPointerUp={onPointerUpPaintPiece}
              />
            </Suspense>
          </ModelErrorBoundary>
        </group>
      )}
    </>
  )
  return hitTestOnly ? (
    <BirdsEyeHitTestOnly>{content}</BirdsEyeHitTestOnly>
  ) : (
    content
  )
})
