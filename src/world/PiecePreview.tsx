import { useFrame } from '@react-three/fiber'
import { Suspense, useEffect, useMemo, useRef } from 'react'
import type { Group } from 'three'
import { getPieceIDForPenMode } from '../data/flatPieceSizes'
import { getLaurAddonHitHex } from '../data/laurAddonStacking'
import { getBattlementPenAim } from '../data/battlementPlacement'
import { getFortressBannerEdge } from '../data/fortressBannerAim'
import {
  areMatchingLaurPillarShapes,
  getLaurPillarStackAltitude,
} from '../data/laurPillarStacking'
import { piecesSoFar } from '../data/pieces'
import { getFortifiedWallTopSupporters } from '../data/pieceSupport'
import { isPortAddonPieceID } from '../data/portPieces'
import {
  getPlacementPreviewProblem,
  getPlacementPreviewState,
} from '../data/placementPreview'
import { isPieceSeatedOnFluid } from '../data/hexGrid/pieceCells'
import { getPlacementPolicy, type ResolvedPlacement } from '../data/placement'
import { getSeatedObstacleDefinition } from '../data/seatedObstacles'
import { getSmartPlacementAltitude } from '../data/smartPlacement'
import { getPaintRotation } from '../data/voidMat'
import { isE2E } from '../e2e/isE2E'
import { useRefreshHoverAfterPlacement } from './useRefreshHoverAfterPlacement'
import { isPlacementResting, usePlacementRest } from './placementRest'
import { setPlacementPreview } from '../e2e/placementPreviewStore'
import useBoundStore from '../store/store'
import type { BoardHex } from '../types'
import { HexTerrain, PiecePrefixes, Pieces } from '../types'
import {
  isFluidTerrainHex,
  getShipPlacementAltitude,
  isSolidTerrainHex,
} from '../utils/board-utils'
import {
  HEXGRID_GLYPH_HEIGHT,
  HEXGRID_HEXCAP_FLUID_HEIGHT,
  HEXGRID_HEXCAP_HEIGHT,
  HEXGRID_HEX_HEIGHT,
  HEXGRID_OBSTACLE_BASE_HEIGHT,
  PIECE_PREVIEW_OPACITY,
} from '../utils/constants'
import { PieceGhost3D } from './PieceGhost3D'
import { PieceRotationPresentation } from './PieceRotationPresentation'
import { genBoardHexID, getBoardHex3DCoords } from '../utils/map-utils'
import { LandPieceGhost } from './LandPieceGhost'
import { getLandPieceGhostSupport } from './landPieceGhostSupport'
import { LaurAddonPreview } from './LaurAddonPreview'
import { PlacementFootprint } from './PlacementFootprint'
import { PlacementPreviewReason } from './PlacementPreviewReason'
import { BattlementPreview } from './models/Battlement'
import { FortressBannerPreview } from './models/FortressBanner'
import BigTree415 from './models/BigTree415'
import Cannon from './models/Cannon'
import ForestTree from './models/ForestTree'
import { FortifiedWallPreview } from './models/FortifiedWall'
import { GlyphModelPreview } from './models/Glyph'
import { LadderPreview } from './models/Ladder'
import { LaurWallPillarPreview } from './models/LaurPillar'
import { LaurWallTrianglePillarPreview } from './models/LaurTrianglePillar'
import MarroHive6 from './models/MarroHive6'
import { MarvelRuinPreview } from './models/MarvelRuin'
import ModelLoader from './models/ModelLoader'
import { ModelErrorBoundary } from './ModelErrorBoundary'
import { Outcrop1Preview } from './models/Outcrop1'
import { Outcrop3Preview } from './models/Outcrop3'
import { Outcrop4Preview } from './models/Outcrop4'
import { Outcrop6Preview } from './models/Outcrop6'
import { RoadWallPreview } from './models/RoadWall'
import { RopeLadder } from './models/RopeLadder'
import { Ruins2Preview } from './models/Ruins2'
import { Ruins3Preview } from './models/Ruins3'
import { ShipBow } from './models/ShipBow'
import { getShipBowRestOffset } from '../data/shipBowRest'
import { getRoadWallHeightOffset } from './roadWallHeight'
import { disableShadowCasting } from './shadowInvalidation'
import { ShipWall } from './models/ShipWall'
import Shroudshroom7 from './models/Shroudshroom7'
import Shroudshroom10 from './models/Shroudshroom10'
import Shroudshroom13 from './models/Shroudshroom13'
import { SnowEvergreenTree } from './models/SnowEvergreenTree'
import { StartZone3D } from './models/StartZone3D'
import { VOID_MAT_PREVIEW_LAYER } from './models/voidMatResources'
import {
  VOID_MAT_Y_OFFSET,
  VoidMat3D,
  VoidMatFallback,
  VoidPylonPreview,
} from './models/VoidAndPylons'
import SuperfrogJungle from './models/SuperfrogJungle'
import {
  getLadderBattlementOptions,
  getObstaclRotation,
  getOptionsForTreeHeight,
  getRoadWallOptions,
  getRuinsOptions,
} from './models/piece-adjustments'

export default function PiecePreview() {
  const previewGroup = useRef<Group>(null)
  const hoveredHex = useBoundStore((s) => s.hoveredHex)
  const hoveredWorldPoint = useBoundStore((s) => s.hoveredWorldPoint)
  const hoveredPieceID = useBoundStore((s) => s.hoveredPieceID)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const setsUsed = useBoundStore((s) => s.hexMap.setsUsed)
  const shape = useBoundStore((s) => s.hexMap.shape)
  const penMode = useBoundStore((s) => s.penMode)
  const penModeSize = useBoundStore((s) => s.pieceSize)
  const penModeRotation = useBoundStore((s) => s.penModeRotation)
  const laurAddonAim = useBoundStore((s) => s.laurAddonAim)
  const isTakingPicture = useBoundStore((s) => s.isTakingPicture)
  const isOverlayPiecesFollowLand = useBoundStore(
    (s) => s.isOverlayPiecesFollowLand,
  )
  const dragPreview = useBoundStore((s) => s.dragPreview)
  const cameraMode = useBoundStore((s) => s.cameraMode)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const pieceKey = getPieceIDForPenMode(penMode, penModeSize)
  const piece = piecesSoFar[pieceKey]
  const hoveredAddon = boardPieces.find(
    (boardPiece) =>
      boardPiece.uid === hoveredPieceID &&
      hoveredHex?.boardPieceUID === hoveredPieceID &&
      isPortAddonPieceID(boardPiece.inventoryID),
  )
  const placementPointerHex = useMemo(
    () => (hoveredAddon ? getLaurAddonHitHex(hoveredAddon) : hoveredHex),
    [hoveredAddon, hoveredHex],
  )
  const previewRotation =
    piece &&
    laurAddonAim?.pieceID === piece.id &&
    laurAddonAim.hexID === placementPointerHex?.id
      ? laurAddonAim.rotation
      : piece
        ? placementPointerHex
          ? getPaintRotation(piece.id, placementPointerHex, penModeRotation)
          : penModeRotation
        : penModeRotation
  const placementWorldPoint =
    piece && isPortAddonPieceID(piece.id)
      ? undefined
      : hoveredAddon
        ? undefined
        : hoveredWorldPoint
  const placementBoard = useMemo(
    () => ({ boardHexes, boardPieces, hexMap: { shape }, setsUsed }),
    [boardHexes, boardPieces, shape, setsUsed],
  )
  useRefreshHoverAfterPlacement()
  const placementRest = usePlacementRest((s) => s.rest)
  const isResting = isPlacementResting(placementRest, {
    hoveredHex,
    boardPieces,
    penMode,
    pieceSize: penModeSize,
    penModeRotation,
    viewingLevel,
    cameraMode,
  })
  const previewState = useMemo(() => {
    if (
      isResting ||
      !placementPointerHex ||
      !piece ||
      penMode === 'select' ||
      isTakingPicture ||
      dragPreview
    ) {
      return null
    }
    const policy = getPlacementPolicy(cameraMode, viewingLevel)
    const rotation =
      piece.id === Pieces.battlement
        ? getBattlementPenAim(
            placementPointerHex,
            hoveredWorldPoint,
            penModeRotation,
            placementBoard,
            policy,
          ).rotation
        : piece.id === Pieces.fortressBanner
          ? getFortressBannerEdge(
              placementPointerHex,
              hoveredWorldPoint,
              penModeRotation,
              placementBoard,
              policy,
            )
          : previewRotation
    return getPlacementPreviewState(
      piece,
      placementPointerHex,
      rotation,
      placementBoard,
      placementWorldPoint,
      isOverlayPiecesFollowLand,
      policy,
      laurAddonAim?.pieceID === piece.id &&
        laurAddonAim.hexID === placementPointerHex.id
        ? laurAddonAim
        : null,
    )
  }, [
    isResting,
    boardHexes,
    boardPieces,
    cameraMode,
    viewingLevel,
    setsUsed,
    hoveredAddon,
    placementPointerHex,
    placementWorldPoint,
    isTakingPicture,
    isOverlayPiecesFollowLand,
    dragPreview,
    penMode,
    laurAddonAim,
    penModeRotation,
    previewRotation,
    piece,
    placementBoard,
  ])
  const previewProblem = useMemo(
    () =>
      previewState
        ? getPlacementPreviewProblem(
            previewState.evaluation.status,
            previewState.evaluation.reason,
            previewState.unsupported,
            previewState.unsupportedReason,
            cameraMode === 'birdsEye' ? 'exact' : 'smart',
          )
        : null,
    [
      cameraMode,
      previewState?.evaluation.reason,
      previewState?.evaluation.status,
      previewState?.unsupported,
      previewState?.unsupportedReason,
    ],
  )

  useEffect(() => {
    if (!isE2E) return
    setPlacementPreview(
      previewState
        ? {
            status: previewState.evaluation.status,
            reason: previewState.evaluation.reason ?? null,
            footprintCount: previewState.evaluation.footprintHexes.length,
            unsupported: previewState.unsupported,
            altitude:
              'blocked' in previewState.resolution
                ? null
                : previewState.resolution.altitude,
            rotation:
              'blocked' in previewState.resolution
                ? null
                : previewState.resolution.rotation,
          }
        : null,
    )
  }, [previewState])

  useFrame(() => {
    if (previewState && previewGroup.current) {
      disableShadowCasting(previewGroup.current)
    }
  })

  if (!placementPointerHex || !piece || !previewState) return null

  const { evaluation, resolution } = previewState
  const reasonAnchor =
    hoveredWorldPoint ?? getBoardHex3DCoords(placementPointerHex)
  const hoveredSurfaceHex =
    placementPointerHex.obstacleHeight &&
    (placementPointerHex.pieceID.includes(PiecePrefixes.castleWall) ||
      placementPointerHex.pieceID.includes(PiecePrefixes.castleArch))
      ? (boardHexes[
          genBoardHexID({
            ...placementPointerHex,
            altitude:
              placementPointerHex.altitude + placementPointerHex.obstacleHeight,
          })
        ] ?? placementPointerHex)
      : placementPointerHex
  const castleCapHex =
    !('blocked' in resolution) && resolution.rule === 'castleCap'
      ? (boardHexes[
          genBoardHexID({
            ...resolution.coords,
            altitude: resolution.altitude,
          })
        ] ?? {
          ...placementPointerHex,
          ...resolution.coords,
          altitude: resolution.altitude,
        })
      : undefined
  const addonPreviewHex =
    !('blocked' in resolution) && piece && isPortAddonPieceID(piece.id)
      ? (boardHexes[
          genBoardHexID({
            ...resolution.coords,
            altitude: resolution.altitude,
          })
        ] ?? {
          ...placementPointerHex,
          ...resolution.coords,
          altitude: resolution.altitude,
        })
      : undefined
  const automaticBaseSupportHexes = previewState.automaticBases?.map(
    (automaticBase) =>
      boardHexes[
        genBoardHexID({
          ...automaticBase.coords,
          altitude: automaticBase.altitude,
        })
      ] ?? {
        ...placementPointerHex,
        ...automaticBase.coords,
        altitude: automaticBase.altitude,
        terrain: HexTerrain.empty,
      },
  )
  const automaticBaseGhostSupports = previewState.automaticBases?.map(
    (automaticBase, index) => {
      const supportHex = automaticBaseSupportHexes?.[index]
      if (!supportHex) return undefined
      return {
        supportHex,
        ...getLandPieceGhostSupport({
          boardHexes,
          boardPieces,
          piece: automaticBase.piece,
          pieceCoords: automaticBase.coords,
          altitude: automaticBase.altitude,
          rotation: automaticBase.rotation,
        }),
      }
    },
  )
  const seatedDefinition =
    piece && getSeatedObstacleDefinition(piece.id, setsUsed)
  const seatedSupportHex =
    !('blocked' in resolution) && seatedDefinition?.baseMode === 'separate'
      ? (() => {
          const seatedSupportID = genBoardHexID({
            ...resolution.coords,
            altitude: resolution.altitude,
          })
          const supportHex = boardHexes[seatedSupportID]
          const supportPiece = boardPieces.find(
            (boardPiece) =>
              boardPiece.uid === supportHex?.boardPieceUID &&
              seatedDefinition.allowedBaseIDs.includes(boardPiece.inventoryID),
          )
          const supportTerrain = supportPiece
            ? supportHex?.terrain
            : piecesSoFar[seatedDefinition.defaultBaseID]?.terrain
          return {
            ...(supportHex ?? placementPointerHex),
            ...resolution.coords,
            altitude: resolution.altitude,
            terrain: supportTerrain ?? HexTerrain.empty,
          }
        })()
      : undefined
  const exactSupportHex =
    cameraMode === 'birdsEye' && !('blocked' in resolution)
      ? (() => {
          const edge =
            piece.id === Pieces.battlement || piece.id === Pieces.ropeLadder
          const coords = edge ? placementPointerHex : resolution.coords
          const altitude = edge ? viewingLevel : resolution.altitude
          const existing = boardHexes[genBoardHexID({ ...coords, altitude })]
          const land =
            existing &&
            (isSolidTerrainHex(existing.terrain) ||
              isFluidTerrainHex(existing.terrain))
          return {
            ...(existing ?? placementPointerHex),
            ...coords,
            altitude,
            terrain: land ? existing.terrain : HexTerrain.empty,
            inventoryID: land ? existing.inventoryID : '',
            pieceID: land ? existing.pieceID : '',
            boardPieceUID: land ? existing.boardPieceUID : undefined,
          }
        })()
      : undefined

  return (
    <group ref={previewGroup} userData={{ shadowPreview: true }}>
      <PlacementFootprint
        status={evaluation.status}
        unsupported={previewState.unsupported}
        footprintHexes={evaluation.footprintHexes}
        hoveredHex={hoveredSurfaceHex}
      />
      {previewProblem && (
        <PlacementPreviewReason
          anchor={reasonAnchor}
          fallbackHex={placementPointerHex}
          footprintHexes={evaluation.footprintHexes}
          problem={previewProblem}
        />
      )}
      {evaluation.status !== 'blocked' &&
        previewState.automaticBases?.map((automaticBase, index) => {
          const ghostSupport = automaticBaseGhostSupports?.[index]
          return ghostSupport ? (
            <LandPieceGhost
              key={`${automaticBase.piece.id}-${index}`}
              piece={automaticBase.piece}
              supportHex={ghostSupport.supportHex}
              underHexes={ghostSupport.underHexes}
              isShipDeckUnder={ghostSupport.isShipDeckUnder}
              rotation={automaticBase.rotation}
            />
          ) : null
        })}
      {evaluation.status !== 'blocked' && (
        <PieceRotationPresentation
          // Each hex has its own marker rotation: snap to it, don't spin
          key={
            piece.id === Pieces.voidMarker
              ? `${placementPointerHex.q},${placementPointerHex.r}`
              : undefined
          }
          targetRotation={
            'blocked' in resolution ? penModeRotation : resolution.rotation
          }
          pivot={placementPointerHex}
        >
          <ModelErrorBoundary key={piece.id} name={piece.title}>
            <PiecePreviewModel
              hoveredHexOverride={
                seatedSupportHex ??
                exactSupportHex ??
                addonPreviewHex ??
                castleCapHex
              }
              unsupported={
                previewState.unsupported && evaluation.status === 'ok'
              }
              rotationOverride={
                'blocked' in resolution ? undefined : resolution.rotation
              }
              roadWallPlacement={
                !('blocked' in resolution) && piece.id === Pieces.roadWall
                  ? resolution
                  : undefined
              }
              canShowGenericGhost={evaluation.status === 'ok'}
              battlementPlacement={
                !('blocked' in resolution) && piece.id === Pieces.battlement
                  ? resolution
                  : undefined
              }
              fortressBannerPlacement={
                !('blocked' in resolution) && piece.id === Pieces.fortressBanner
                  ? resolution
                  : undefined
              }
            />
          </ModelErrorBoundary>
        </PieceRotationPresentation>
      )}
    </group>
  )
}

function PiecePreviewModel({
  hoveredHexOverride,
  rotationOverride,
  unsupported,
  roadWallPlacement,
  canShowGenericGhost,
  battlementPlacement,
  fortressBannerPlacement,
}: {
  hoveredHexOverride?: BoardHex
  rotationOverride?: number
  unsupported: boolean
  roadWallPlacement?: Pick<ResolvedPlacement, 'coords' | 'altitude'>
  canShowGenericGhost: boolean
  battlementPlacement?: Pick<ResolvedPlacement, 'coords' | 'altitude'>
  fortressBannerPlacement?: Pick<ResolvedPlacement, 'coords' | 'altitude'>
}) {
  const hoveredHex = useBoundStore((s) => s.hoveredHex)
  const hoveredPieceID = useBoundStore((s) => s.hoveredPieceID)
  const isExact = useBoundStore((s) => s.cameraMode === 'birdsEye')
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const unsupportedPieceUIDs = useBoundStore((s) => s.unsupportedPieceUIDs)
  const hoveredPiece = isExact
    ? undefined
    : boardPieces.find((bp) => bp.uid === hoveredPieceID)
  const penMode = useBoundStore((s) => s.penMode)
  const penModeSize = useBoundStore((s) => s.pieceSize)

  // Determine the piece to preview based on penMode and pieceSize
  const pieceKey = getPieceIDForPenMode(penMode, penModeSize)
  const piece = piecesSoFar[pieceKey]
  const hoveredPieceSupportHexID = hoveredPiece
    ? genBoardHexID({
        ...hoveredPiece.pieceCoords,
        altitude: hoveredPiece.altitude,
      })
    : ''
  const hoveredPieceSupportHex = hoveredPieceSupportHexID
    ? boardHexes?.[hoveredPieceSupportHexID]
    : undefined
  const isHoveringPreviewSupportPiece =
    hoveredPiece?.inventoryID === Pieces.ladder && penMode === Pieces.ladder
  const hoveredHexAtPointer =
    hoveredHex ??
    (isHoveringPreviewSupportPiece ? hoveredPieceSupportHex : undefined)
  const hoveredHexForModel =
    isHoveringPreviewSupportPiece && hoveredPieceSupportHex
      ? hoveredPieceSupportHex
      : (hoveredHexOverride ?? hoveredHexAtPointer)
  const penModeRotation = useBoundStore((s) => s.penModeRotation)
  const hoveredHexForPreview = useMemo(() => {
    if (hoveredHexOverride) return hoveredHexOverride
    if (!piece || !hoveredHexForModel) return hoveredHexForModel
    if (isPortAddonPieceID(piece.id)) return hoveredHexForModel
    const altitude = getSmartPlacementAltitude({
      boardHexes,
      boardPieces,
      piece,
      pieceCoords: hoveredHexForModel,
      altitude: hoveredHexForModel.altitude,
      rotation: penModeRotation,
    })
    if (altitude === hoveredHexForModel.altitude) return hoveredHexForModel
    const support =
      boardHexes[genBoardHexID({ ...hoveredHexForModel, altitude })]
    return {
      ...hoveredHexForModel,
      altitude,
      terrain: support?.terrain ?? HexTerrain.empty,
    }
  }, [
    boardHexes,
    boardPieces,
    hoveredHexForModel,
    hoveredHexOverride,
    penModeRotation,
    piece,
  ])

  /* Piece Preview:
  1. A solid/fluid/empty cap (preview anything except laur-addons)
  2. Laur Pillar / Triangle (preview laud-addons)
  3. Castle Walls onto Walls (preview stacking)
  4. 
  */
  const isTakingPicture = useBoundStore((s) => s.isTakingPicture)
  const pieceID = piece?.id ?? ''

  //EARLY RETURN:  Only show preview if hovering a valid hex, a piece is defined, penMode is not 'select', and map picture not being taken
  if (
    !hoveredHexForPreview ||
    !piece ||
    penMode === 'select' ||
    isTakingPicture
  ) {
    return null
  }

  const isRoadWall = pieceID === Pieces.roadWall
  const isBattlement = pieceID === Pieces.battlement
  const isFortressBanner = pieceID === Pieces.fortressBanner
  const mirrorRotation = (penModeRotation + 3) % 6
  const { x, y, z, yWithBase, yBase, yBaseCap, yGlyph, yGlyphFluidUnder } =
    getBoardHex3DCoords(hoveredHexForPreview)
  const { y: yShip } = getBoardHex3DCoords({
    ...hoveredHexForPreview,
    altitude: getShipPlacementAltitude(hoveredHexForPreview.altitude),
  })
  const isUnderHexFluid = isFluidTerrainHex(hoveredHexForPreview?.terrain)
  const isUnderHexLadder = hoveredPiece?.inventoryID === Pieces.ladder
  const isLadderChainOnFluid = (() => {
    if (!isUnderHexLadder)
      return isFluidTerrainHex(hoveredHexForPreview?.terrain)
    const supportHex = hoveredPieceSupportHex
    if (!supportHex) return false
    if (isFluidTerrainHex(supportHex.terrain)) return true
    if (supportHex.terrain !== HexTerrain.ladder) return false
    let checkAlt = (hoveredPiece?.altitude ?? 0) - 1
    while (checkAlt >= 0) {
      const checkHex =
        boardHexes?.[
          genBoardHexID({ ...hoveredPiece?.pieceCoords, altitude: checkAlt })
        ]
      if (!checkHex) return false
      if (checkHex.terrain === HexTerrain.ladder) {
        checkAlt--
        continue
      }
      return isFluidTerrainHex(checkHex.terrain)
    }
    return false
  })()
  const isUnderHexCastleWallArch =
    hoveredHexForPreview.inventoryID === Pieces.castleArch ||
    hoveredHexForPreview.inventoryID === Pieces.castleArchNoDoor ||
    hoveredHexForPreview.inventoryID === Pieces.castleWallCorner ||
    hoveredHexForPreview.inventoryID === Pieces.castleWallEnd ||
    hoveredHexForPreview.inventoryID === Pieces.castleWallStraight
  const isLaurWallAddon = isPortAddonPieceID(piece.id)
  const isSolidSubterrain = isSolidTerrainHex(piece?.terrain)
  const isFluidSubterrain = isFluidTerrainHex(piece?.terrain)
  const isLaurSquarePillarHex =
    piece.id === Pieces.laurWallSquarePillar ||
    piece.id === Pieces.laurWallPillarStackable
  const isLaurTrianglePillarHex = pieceID === Pieces.laurWallTrianglePillar
  const isPowerGlyphHex = piece?.terrain === HexTerrain.glyphPower
  const isTreasureGlyphHex = piece?.terrain === HexTerrain.glyphTreasure
  const isStartZoneHex = piece?.terrain === HexTerrain.startZone
  const isTreeHex =
    pieceID === Pieces.tree10 ||
    pieceID === Pieces.tree11 ||
    pieceID === Pieces.tree12
  const isSnowTreeHex =
    pieceID === Pieces.snowTree10 || pieceID === Pieces.snowTree12
  const isBigTreeHex = pieceID.endsWith(Pieces.tree415)

  // const isShowEmptyHexes =
  //   !isTakingPicture && hoveredHex.terrain === HexTerrain.empty
  // const isStartZoneHex = hoveredHex.terrain === HexTerrain.startZone
  // const isHeightRingedHex =
  //   (isSolidTerrainHex(hoveredHex.terrain) && !hoveredHex.isCap) ||
  //   isShowEmptyHexes
  // const isObstacleHex =
  //   hoveredHex.isObstacleOrigin || hoveredHex.isObstacleAuxiliary
  const isLaurBrushHex = piece.id === Pieces.laurBrush10
  const isTicallaBrushHex = piece.id === Pieces.brush9
  const isSwampBrushHex = piece.id === Pieces.swampBrush10
  const isTicallaPalmHex =
    pieceID === Pieces.palm16 ||
    pieceID === Pieces.palm14 ||
    pieceID === Pieces.palm15
  const isLaurPalmHex =
    pieceID === Pieces.laurPalm13 ||
    pieceID === Pieces.laurPalm14 ||
    pieceID === Pieces.laurPalm15
  const isShroudshroom7Hex = pieceID === Pieces.shroudshroom7
  const isShroudshroom10Hex = pieceID === Pieces.shroudshroom10
  const isShroudshroom13Hex = pieceID === Pieces.shroudshroom13
  const isShipWallHex = pieceID === Pieces.shipWall
  const isShipBowHex = pieceID === Pieces.shipBow
  const isCannonHex = pieceID === Pieces.cannon
  const isRopeLadderHex = pieceID === Pieces.ropeLadder
  const isGlacier1Hex = pieceID === Pieces.glacier1
  const isOutcrop1Hex = pieceID === Pieces.outcrop1
  const isLavaRockOutcrop1Hex = pieceID === Pieces.lavaRockOutcrop1
  const isToxicOutcrop1Hex = pieceID === Pieces.toxicOutcrop1
  const isCastleBaseEnd = pieceID === Pieces.castleBaseEnd
  const isCastleBaseStraight = pieceID === Pieces.castleBaseStraight
  const isCastleBaseCorner = pieceID === Pieces.castleBaseCorner
  const isCastleWallEnd = pieceID === Pieces.castleWallEnd
  const isCastleWallStraight = pieceID === Pieces.castleWallStraight
  const isCastleWallCorner = pieceID === Pieces.castleWallCorner
  const isCastleArch =
    pieceID === Pieces.castleArch || pieceID === Pieces.castleArchNoDoor

  const isHiveHex = pieceID === Pieces.hive
  const isLadderHex = piece?.terrain === HexTerrain.ladder
  const isOutcrop3Hex = pieceID === Pieces.outcrop3
  const isLavaRockOutcrop3Hex = pieceID === Pieces.lavaRockOutcrop3
  const isToxicOutcrop3Hex = pieceID === Pieces.toxicOutcrop3
  const isGlacier3Hex = pieceID === Pieces.glacier3
  const isGlacier4Hex = pieceID === Pieces.glacier4
  const isGlacier6Hex = pieceID === Pieces.glacier6
  const isRuin2Hex = pieceID === Pieces.ruins2
  const isRuin3Hex = pieceID === Pieces.ruins3
  const isFortifiedWallHex = pieceID === Pieces.fortifiedWall
  const isMarvelRuinHex =
    pieceID === Pieces.marvel ||
    pieceID === Pieces.marvelBroken ||
    pieceID === Pieces.marvelNoUpper ||
    pieceID === Pieces.marvelNoUpperBroken

  const resolvedRotation = rotationOverride ?? penModeRotation
  const ruinsOptions = getRuinsOptions(resolvedRotation)
  const pieceRotation = (resolvedRotation * -Math.PI) / 3

  const isLandBeneath =
    isSolidTerrainHex(hoveredHexForPreview?.terrain) ||
    isFluidTerrainHex(hoveredHexForPreview?.terrain)
  const isEmptyBeneath = hoveredHexForPreview?.terrain === HexTerrain.empty
  const isCastleCapBeneath =
    hoveredHexForPreview?.terrain === HexTerrain.castleWall &&
    !hoveredHexForPreview.isObstacleOrigin
  const isCastleBaseBeneath =
    hoveredHexForPreview?.terrain === HexTerrain.castleBase
  const isSolidBeneath = isSolidTerrainHex(hoveredHexForPreview.terrain)
  const isSolidOrEmptyBeneath = isSolidBeneath || isEmptyBeneath
  const isLandOrEmptyBeneath = isLandBeneath || isEmptyBeneath
  const isFluidBeneathForLandPreview = isFluidTerrainHex(
    hoveredHexForPreview.terrain,
  )
  // Solid land can only go on a fluid hex once that fluid sits on a half level (never on
  // a whole-level fluid cap); fluid can stack on a fluid hex at any level.
  const canPlaceSolidOnFluid =
    isFluidBeneathForLandPreview &&
    !Number.isInteger(hoveredHexForPreview.altitude)
  const isUnderHexLaurPillar =
    hoveredHexForPreview.inventoryID === Pieces.laurWallSquarePillar ||
    hoveredHexForPreview.inventoryID === Pieces.laurWallPillarStackable ||
    hoveredHexForPreview.inventoryID === Pieces.laurWallTrianglePillar ||
    hoveredPiece?.inventoryID === Pieces.laurWallSquarePillar ||
    hoveredPiece?.inventoryID === Pieces.laurWallPillarStackable ||
    hoveredPiece?.inventoryID === Pieces.laurWallTrianglePillar
  const isPillarPenMode = isLaurSquarePillarHex || isLaurTrianglePillarHex
  const isMatchingPillarStackTarget = areMatchingLaurPillarShapes(
    piece.id,
    hoveredHexForPreview.inventoryID,
  )
  const canStackOnPillar =
    isPillarPenMode && isUnderHexLaurPillar && isMatchingPillarStackTarget
  const landGhostSupport =
    isSolidSubterrain || isFluidSubterrain
      ? getLandPieceGhostSupport({
          boardHexes,
          boardPieces,
          piece,
          pieceCoords: hoveredHexForPreview,
          altitude: hoveredHexForPreview.altitude,
          rotation: penModeRotation,
        })
      : undefined
  const canPlaceLandOnFortifiedWallTop =
    (isSolidSubterrain || isFluidSubterrain) &&
    landGhostSupport !== undefined &&
    getFortifiedWallTopSupporters(
      boardPieces,
      landGhostSupport.footprintCoords,
      hoveredHexForPreview.altitude,
      (uid) => !unsupportedPieceUIDs.includes(uid),
    ).length > 0
  const supportingPillar = canStackOnPillar
    ? boardPieces.find((bp) => bp.uid === hoveredHexForPreview.boardPieceUID)
    : undefined
  const stackPreviewHex = canStackOnPillar
    ? {
        ...hoveredHexForPreview,
        altitude: getLaurPillarStackAltitude(
          supportingPillar?.altitude ?? hoveredHexForPreview.altitude,
        ),
      }
    : null
  const stackPreviewCoords = stackPreviewHex
    ? getBoardHex3DCoords(stackPreviewHex)
    : null
  const stackPillarYOffset = canStackOnPillar ? HEXGRID_OBSTACLE_BASE_HEIGHT : 0
  const stackPreviewRotation =
    canStackOnPillar && hoveredHexForPreview?.pieceRotation !== undefined
      ? (hoveredHexForPreview.pieceRotation * -Math.PI) / 3
      : pieceRotation

  // Show land tiles: solid on solid/table/whole-level-fluid, fluid on solid/table/any fluid
  if (
    (isSolidSubterrain && (isSolidOrEmptyBeneath || canPlaceSolidOnFluid)) ||
    (isFluidSubterrain &&
      (isSolidOrEmptyBeneath || isFluidBeneathForLandPreview)) ||
    canPlaceLandOnFortifiedWallTop ||
    (isUnderHexCastleWallArch && piece?.terrain === HexTerrain.wallWalk)
  ) {
    return (
      <LandPieceGhost
        piece={piece}
        supportHex={hoveredHexForPreview}
        underHexes={landGhostSupport?.underHexes ?? []}
        isShipDeckUnder={landGhostSupport?.isShipDeckUnder}
        rotation={penModeRotation}
      />
    )
  }
  if (isLaurWallAddon) {
    return (
      <LaurAddonPreview
        piece={piece}
        coords={hoveredHexForPreview}
        altitude={hoveredHexForPreview.altitude}
        rotation={resolvedRotation}
        unsupported={unsupported}
      />
    )
  }
  // VOID AND PYLONS (VC): a pylon on its support like a placed one, and the
  // mat flat on the table wherever the pointer is.
  if (
    (pieceID === Pieces.twoWayPylon || pieceID === Pieces.threeWayPylon) &&
    isLandOrEmptyBeneath
  ) {
    return (
      <group
        position={[
          x,
          y -
            (isUnderHexFluid
              ? HEXGRID_HEX_HEIGHT - HEXGRID_HEXCAP_FLUID_HEIGHT
              : 0),
          z,
        ]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <VoidPylonPreview inventoryID={pieceID} />
        </Suspense>
      </group>
    )
  }
  if (pieceID === Pieces.voidMat || pieceID === Pieces.voidMarker) {
    const isMarker = pieceID === Pieces.voidMarker
    return (
      <group
        position={[x, VOID_MAT_Y_OFFSET, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense
          fallback={
            <VoidMatFallback
              isMarker={isMarker}
              layer={VOID_MAT_PREVIEW_LAYER}
              opacity={PIECE_PREVIEW_OPACITY}
            />
          }
        >
          <VoidMat3D
            isMarker={isMarker}
            opacity={PIECE_PREVIEW_OPACITY}
            layer={VOID_MAT_PREVIEW_LAYER}
          />
        </Suspense>
      </group>
    )
  }
  if (isLaurSquarePillarHex && (isLandOrEmptyBeneath || canStackOnPillar)) {
    return (
      <group
        position={[
          canStackOnPillar ? (stackPreviewCoords?.x ?? x) : x,
          canStackOnPillar
            ? HEXGRID_HEX_HEIGHT +
              (stackPreviewCoords?.yWithBase ?? yWithBase) -
              stackPillarYOffset
            : (isUnderHexFluid
                ? yGlyphFluidUnder + HEXGRID_GLYPH_HEIGHT + HEXGRID_HEX_HEIGHT
                : yGlyph + HEXGRID_GLYPH_HEIGHT) +
              HEXGRID_HEXCAP_FLUID_HEIGHT / 2 +
              HEXGRID_HEX_HEIGHT,
          canStackOnPillar ? (stackPreviewCoords?.z ?? z) : z,
        ]}
        rotation={[0, stackPreviewRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <LaurWallPillarPreview showBaseMesh={!canStackOnPillar} />
        </Suspense>
      </group>
    )
  }
  if (isLaurTrianglePillarHex && (isLandOrEmptyBeneath || canStackOnPillar)) {
    return (
      <group
        position={[
          canStackOnPillar ? (stackPreviewCoords?.x ?? x) : x,
          canStackOnPillar
            ? HEXGRID_HEX_HEIGHT +
              (stackPreviewCoords?.yWithBase ?? yWithBase) -
              stackPillarYOffset
            : (isUnderHexFluid
                ? yGlyphFluidUnder + HEXGRID_GLYPH_HEIGHT + HEXGRID_HEX_HEIGHT
                : yGlyph + HEXGRID_GLYPH_HEIGHT) +
              HEXGRID_HEXCAP_FLUID_HEIGHT / 2 +
              HEXGRID_HEX_HEIGHT,
          canStackOnPillar ? (stackPreviewCoords?.z ?? z) : z,
        ]}
        rotation={[0, stackPreviewRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <LaurWallTrianglePillarPreview
            pieceRotation={stackPreviewRotation}
            showBaseMesh={!canStackOnPillar}
          />
        </Suspense>
      </group>
    )
  }
  if (isShroudshroom7Hex && isLandOrEmptyBeneath) {
    return (
      <group position={[x, y, z]} rotation={[0, pieceRotation, 0]}>
        <Suspense fallback={<ModelLoader />}>
          <Shroudshroom7 />
        </Suspense>
      </group>
    )
  }
  if (isShroudshroom10Hex && isLandOrEmptyBeneath) {
    return (
      <group position={[x, y, z]} rotation={[0, pieceRotation, 0]}>
        <Suspense fallback={<ModelLoader />}>
          <Shroudshroom10 />
        </Suspense>
      </group>
    )
  }
  if (isShroudshroom13Hex && isLandOrEmptyBeneath) {
    return (
      <group position={[x, y, z]} rotation={[0, pieceRotation, 0]}>
        <Suspense fallback={<ModelLoader />}>
          <Shroudshroom13 />
        </Suspense>
      </group>
    )
  }
  if (isShipWallHex && isLandOrEmptyBeneath) {
    return (
      <group
        // ships never drop to a fluid cap: they sit at the full level
        position={[x, yShip + HEXGRID_HEXCAP_HEIGHT / 2, z]}
        rotation={[0, getObstaclRotation(penModeRotation), 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <ShipWall />
        </Suspense>
      </group>
    )
  }
  if (isShipBowHex && isLandOrEmptyBeneath) {
    // The bow sits at the full level, but its model rests on a single fluid
    // tile (visual only, see data/shipBowRest.ts)
    const bowRestOffset = getShipBowRestOffset(
      {
        inventoryID: pieceID,
        altitude: hoveredHexForPreview.altitude,
        rotation: penModeRotation,
        pieceCoords: hoveredHexForPreview,
      },
      boardHexes,
    )
    return (
      <group
        position={[x, yShip + HEXGRID_HEXCAP_HEIGHT / 2 + bowRestOffset, z]}
        rotation={[0, getObstaclRotation(penModeRotation), 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <ShipBow />
        </Suspense>
      </group>
    )
  }
  if (isCannonHex && isLandOrEmptyBeneath) {
    return (
      <group
        userData={{ penPreviewPieceID: pieceID }}
        position={[
          x,
          y -
            (isUnderHexFluid
              ? HEXGRID_HEX_HEIGHT - HEXGRID_HEXCAP_FLUID_HEIGHT
              : 0),
          z,
        ]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <Cannon />
        </Suspense>
      </group>
    )
  }
  if (isRopeLadderHex && (isSolidBeneath || (isExact && isEmptyBeneath))) {
    return (
      <group position={[x, y, z]} rotation={[0, pieceRotation, 0]}>
        <Suspense fallback={<ModelLoader />}>
          <RopeLadder />
        </Suspense>
      </group>
    )
  }
  if (
    (isGlacier1Hex ||
      isOutcrop1Hex ||
      isLavaRockOutcrop1Hex ||
      isToxicOutcrop1Hex) &&
    isSolidOrEmptyBeneath
  ) {
    return (
      <group
        position={[x, yWithBase + HEXGRID_HEX_HEIGHT, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <Outcrop1Preview
            isLavaRock={isLavaRockOutcrop1Hex}
            isGlacier={isGlacier1Hex}
            isToxic={isToxicOutcrop1Hex}
          />
        </Suspense>
      </group>
    )
  }
  if (isTreeHex && isSolidOrEmptyBeneath) {
    return (
      <group
        scale={[
          getOptionsForTreeHeight(pieceID).scaleX,
          getOptionsForTreeHeight(pieceID).scaleY,
          getOptionsForTreeHeight(pieceID).scaleX,
        ]}
        position={[x, yWithBase + HEXGRID_HEX_HEIGHT, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <ForestTree />
        </Suspense>
      </group>
    )
  }
  if (isSnowTreeHex && isSolidOrEmptyBeneath) {
    return (
      <group
        scale={[
          getOptionsForTreeHeight(pieceID).scaleX,
          getOptionsForTreeHeight(pieceID).scaleY,
          getOptionsForTreeHeight(pieceID).scaleX,
        ]}
        position={[x, yWithBase + HEXGRID_HEX_HEIGHT, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <SnowEvergreenTree pieceID={pieceID} />
        </Suspense>
      </group>
    )
  }
  if (isCastleArch && isSolidOrEmptyBeneath) {
    return (
      <PieceGhost3D
        bp={{
          uid: 'pen-preview',
          inventoryID: pieceID,
          altitude: hoveredHexForPreview.altitude,
          rotation: resolvedRotation,
          pieceCoords: hoveredHexForPreview,
        }}
        kind="pen"
      />
    )
  }
  if (
    (isCastleWallCorner || isCastleWallEnd || isCastleWallStraight) &&
    (isSolidOrEmptyBeneath || isCastleCapBeneath || isCastleBaseBeneath)
  ) {
    return (
      <PieceGhost3D
        bp={{
          uid: 'pen-preview',
          inventoryID: pieceID,
          altitude: hoveredHexForPreview.altitude,
          rotation: resolvedRotation,
          pieceCoords: hoveredHexForPreview,
        }}
        kind="pen"
      />
    )
  }
  if (
    (isCastleBaseCorner || isCastleBaseEnd || isCastleBaseStraight) &&
    isSolidOrEmptyBeneath
  ) {
    return (
      <PieceGhost3D
        bp={{
          uid: 'pen-preview',
          inventoryID: pieceID,
          altitude: hoveredHexForPreview.altitude,
          rotation: resolvedRotation,
          pieceCoords: hoveredHexForPreview,
        }}
        kind="pen"
      />
    )
  }
  if (isBigTreeHex && isSolidOrEmptyBeneath) {
    return (
      <group position={[x, y, z]} rotation={[0, pieceRotation, 0]}>
        <Suspense fallback={<ModelLoader />}>
          <BigTree415 />
        </Suspense>
      </group>
    )
  }
  if (isTicallaPalmHex && isSolidOrEmptyBeneath) {
    return (
      <group
        position={[x, yBaseCap + HEXGRID_HEX_HEIGHT, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <SuperfrogJungle pieceID={pieceID} opacity={PIECE_PREVIEW_OPACITY} />
        </Suspense>
      </group>
    )
  }
  if (isLaurPalmHex && isSolidOrEmptyBeneath) {
    return (
      <group
        position={[x, yBaseCap + HEXGRID_HEX_HEIGHT, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <SuperfrogJungle pieceID={pieceID} opacity={PIECE_PREVIEW_OPACITY} />
        </Suspense>
      </group>
    )
  }
  if (isLaurBrushHex && isSolidOrEmptyBeneath) {
    return (
      <group
        position={[x, yBaseCap + HEXGRID_HEX_HEIGHT, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <SuperfrogJungle pieceID={pieceID} opacity={PIECE_PREVIEW_OPACITY} />
        </Suspense>
      </group>
    )
  }
  if (isTicallaBrushHex && isSolidOrEmptyBeneath) {
    return (
      <group
        position={[x, yBaseCap + HEXGRID_HEX_HEIGHT, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <SuperfrogJungle pieceID={pieceID} opacity={PIECE_PREVIEW_OPACITY} />
        </Suspense>
      </group>
    )
  }
  if (isSwampBrushHex && isSolidOrEmptyBeneath) {
    return (
      <group
        position={[x, yBaseCap + HEXGRID_HEX_HEIGHT, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <SuperfrogJungle pieceID={pieceID} opacity={PIECE_PREVIEW_OPACITY} />
        </Suspense>
      </group>
    )
  }
  if (isHiveHex && isLandOrEmptyBeneath) {
    return (
      <group
        position={[x, yWithBase, z]}
        rotation={[0, getObstaclRotation(penModeRotation), 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <MarroHive6 />
        </Suspense>
      </group>
    )
  }
  if (isRuin2Hex && isSolidOrEmptyBeneath) {
    return (
      <group
        position={[
          x + ruinsOptions.xAdd,
          yBaseCap + HEXGRID_HEX_HEIGHT,
          z + ruinsOptions.zAdd,
        ]}
        rotation={[0, ruinsOptions.rotationY, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <Ruins2Preview />
        </Suspense>
      </group>
    )
  }
  if (isRuin3Hex && isSolidOrEmptyBeneath) {
    return (
      <group
        position={[
          x + ruinsOptions.xAdd,
          yBaseCap + HEXGRID_HEX_HEIGHT,
          z + ruinsOptions.zAdd,
        ]}
        rotation={[0, ruinsOptions.rotationY, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <Ruins3Preview />
        </Suspense>
      </group>
    )
  }
  if (isFortifiedWallHex && isSolidOrEmptyBeneath) {
    return (
      <group
        position={[x, yBaseCap + HEXGRID_HEX_HEIGHT, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <FortifiedWallPreview />
        </Suspense>
      </group>
    )
  }
  if (isMarvelRuinHex && isSolidOrEmptyBeneath) {
    return (
      <group
        position={[x, yBaseCap + HEXGRID_HEX_HEIGHT, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <MarvelRuinPreview
            isUpperFloor={
              pieceID === Pieces.marvel || pieceID === Pieces.marvelBroken
            }
            isWallIntact={
              pieceID === Pieces.marvel || pieceID === Pieces.marvelNoUpper
            }
          />
        </Suspense>
      </group>
    )
  }
  if (isPowerGlyphHex || (isTreasureGlyphHex && isLandOrEmptyBeneath)) {
    return (
      <group
        position={[
          x,
          isUnderHexFluid
            ? yGlyphFluidUnder + HEXGRID_HEX_HEIGHT
            : yGlyph + HEXGRID_HEX_HEIGHT,
          z,
        ]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <GlyphModelPreview inventoryID={pieceID} />
        </Suspense>
      </group>
    )
  }
  if (isStartZoneHex && isLandOrEmptyBeneath) {
    return (
      <group
        position={[x, yBase + HEXGRID_HEX_HEIGHT, z]}
        rotation={[0, pieceRotation, 0]}
      >
        <StartZone3D inventoryID={pieceID} />
      </group>
    )
  }
  // if(XXX){
  //   return(

  //   )
  // }
  if (isLadderHex && (isUnderHexLadder || isLandOrEmptyBeneath)) {
    const ladderRotation = isUnderHexLadder
      ? hoveredPiece.rotation
      : resolvedRotation
    return (
      <group
        position={[
          x + getLadderBattlementOptions(ladderRotation).xAdd,
          y +
            HEXGRID_HEXCAP_HEIGHT / 2 +
            (isUnderHexLadder ? 2 * HEXGRID_HEX_HEIGHT : 0) -
            (isLadderChainOnFluid
              ? HEXGRID_HEX_HEIGHT - HEXGRID_HEXCAP_FLUID_HEIGHT
              : 0),
          z + getLadderBattlementOptions(ladderRotation).zAdd,
        ]}
        rotation={[0, (ladderRotation * -Math.PI) / 3, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <LadderPreview />
        </Suspense>
      </group>
    )
  }
  if (isGlacier4Hex && isSolidOrEmptyBeneath) {
    return (
      <group
        position={[x, yWithBase, z]}
        rotation={[0, getObstaclRotation(penModeRotation), 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <Outcrop4Preview />
        </Suspense>
      </group>
    )
  }
  if (isGlacier6Hex && isSolidOrEmptyBeneath) {
    return (
      <group
        position={[x, yWithBase, z]}
        rotation={[0, getObstaclRotation(penModeRotation), 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <Outcrop6Preview />
        </Suspense>
      </group>
    )
  }
  if (
    (isOutcrop3Hex ||
      isLavaRockOutcrop3Hex ||
      isToxicOutcrop3Hex ||
      isGlacier3Hex) &&
    isSolidOrEmptyBeneath
  ) {
    return (
      <group
        position={[x, yWithBase, z]}
        rotation={[0, getObstaclRotation(penModeRotation), 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <Outcrop3Preview
            isGlacier={piece?.terrain === HexTerrain.glacier}
            isLavaRock={piece?.terrain === HexTerrain.lavaRockOutcrop}
            isToxic={piece?.terrain === HexTerrain.toxicOutcrop}
          />
        </Suspense>
      </group>
    )
  }
  if (isRoadWall) {
    const roadWallCoords = roadWallPlacement?.coords ?? hoveredHexForPreview
    const roadWallAltitude =
      roadWallPlacement?.altitude ?? hoveredHexForPreview.altitude
    const {
      x: xRoadWall,
      y: yRoadWall,
      z: zRoadWall,
    } = getBoardHex3DCoords({
      ...roadWallCoords,
      altitude: roadWallAltitude + 1,
    })
    const heightOffset = getRoadWallHeightOffset(
      roadWallPlacement !== undefined &&
        isPieceSeatedOnFluid(
          {
            inventoryID: piece.id,
            pieceCoords: roadWallCoords,
            rotation: resolvedRotation,
            altitude: roadWallAltitude,
          },
          boardHexes,
          boardPieces,
        ),
    )
    return (
      <group
        position={[
          xRoadWall + getRoadWallOptions(resolvedRotation).xAdd,
          yRoadWall - HEXGRID_HEX_HEIGHT + heightOffset,
          zRoadWall + getRoadWallOptions(resolvedRotation).zAdd,
        ]}
        rotation={[0, pieceRotation, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <RoadWallPreview />
        </Suspense>
      </group>
    )
  }
  if (isBattlement) {
    if (battlementPlacement) {
      const { x, y, z } = getBoardHex3DCoords({
        ...battlementPlacement.coords,
        altitude: battlementPlacement.altitude + 1,
      })
      const options = getLadderBattlementOptions(resolvedRotation)
      return (
        <group
          position={[
            x + options.xAdd,
            y - HEXGRID_HEX_HEIGHT + HEXGRID_HEXCAP_HEIGHT / 2,
            z + options.zAdd,
          ]}
          rotation={[0, (resolvedRotation * -Math.PI) / 3, 0]}
        >
          <Suspense fallback={<ModelLoader />}>
            <BattlementPreview />
          </Suspense>
        </group>
      )
    }
    if (isFortressBanner && fortressBannerPlacement) {
      const options = getLadderBattlementOptions(resolvedRotation)
      const position = getBoardHex3DCoords({
        ...fortressBannerPlacement.coords,
        altitude: fortressBannerPlacement.altitude + 1,
      })
      return (
        <group
          position={[
            position.x + options.xAdd,
            position.y - HEXGRID_HEX_HEIGHT + HEXGRID_HEXCAP_HEIGHT / 2,
            position.z + options.zAdd,
          ]}
          rotation={[0, (resolvedRotation * -Math.PI) / 3, 0]}
        >
          <Suspense fallback={<ModelLoader />}>
            <FortressBannerPreview />
          </Suspense>
        </group>
      )
    }
    const battlementClickedHexCoords = {
      ...hoveredHexForPreview,
      altitude: hoveredHexForPreview.altitude - 1,
    }
    const {
      x: xBattlement,
      y: yBattlement,
      z: zBattlement,
    } = getBoardHex3DCoords(battlementClickedHexCoords)
    return (
      <group
        position={[
          xBattlement + getLadderBattlementOptions(penModeRotation).xAdd,
          yBattlement + HEXGRID_HEXCAP_HEIGHT / 2,
          zBattlement + getLadderBattlementOptions(penModeRotation).zAdd,
        ]}
        rotation={[0, (mirrorRotation * -Math.PI) / 3, 0]}
      >
        <Suspense fallback={<ModelLoader />}>
          <BattlementPreview />
        </Suspense>
      </group>
    )
  }
  if (!canShowGenericGhost) return null
  return (
    <PieceGhost3D
      bp={{
        uid: 'pen-preview',
        inventoryID: pieceID,
        altitude: hoveredHexForPreview.altitude,
        rotation: resolvedRotation,
        pieceCoords: hoveredHexForPreview,
      }}
      kind="pen"
    />
  )
}
