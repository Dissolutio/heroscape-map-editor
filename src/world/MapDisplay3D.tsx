import { useThree } from '@react-three/fiber'
import { endPick } from '../controls/buildDock/choosePiece'
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type React from 'react'
import { type Group, type Object3DEventMap, Raycaster, Vector2 } from 'three'
import { worldToCube } from '../data/dragMove.ts'
import { getInfiniteMapContentBounds } from '../data/infiniteMap.ts'
import { getFlatTileRecipe } from '../flat-tiles/converter.ts'
import {
  classifyBirdsEyeLevel,
  getBirdsEyeDisplayedLevels,
  getBirdsEyeGhostDistanceBucket,
  getBirdsEyeGhostOpacity,
  partitionBirdsEyeGeometry,
  type BirdsEyeVisibility,
} from '../data/birdsEyeVisibility.ts'
import { mapTableHexes } from '../data/fitMapToPieces.ts'
import { isCellsOverlay, isPerHexLandOverride } from '../e2e/isE2E.ts'
import { useMiddleClickPickPenMode } from '../hooks/useMiddleClickPickPenMode.tsx'
import { useStableCallback } from '../hooks/useStableCallback.ts'
import useBoundStore from '../store/store.ts'
import type { BoardHex, BoardHexes, BoardPiece } from '../types.ts'
import {
  getBoardHex3DCoords,
  getBoardHexesRectangularMapDimensions,
} from '../utils/map-utils.ts'
import { MapBoardPiece3D } from './MapBoardPiece3D.tsx'
import InfiniteTablePickSurface from './InfiniteTablePickSurface.tsx'
import {
  getDragSourcePreview,
  isVoidMatDragging,
} from './drag/dragController.ts'
import ObjectiveMarkerPlacementPreview from './ObjectiveMarkerPlacementPreview.tsx'
import { OperationPiecePreviews } from './OperationPiecePreviews.tsx'
import PiecePreview from './PiecePreview.tsx'
import { TableSurfaceMesh } from './TableSurfaceMesh.tsx'
import InfiniteGrid from './InfiniteGrid.tsx'
import { DragPreview3D } from './drag/DragPreview3D.tsx'
import { useConflictInspection } from './conflictInspection'
import { PieceOutlineLayer } from './PieceOutlineLayer'
import { useArrivingUIDs } from './arrivingPieces.ts'
import { PieceMotionLayer, usePieceMotionUIDs } from './PieceMotionLayer.tsx'
import { clearLastPointerWorldPoint } from './hoverWorldPoint.ts'
import { getInstanceBoardHexes } from './instanceBoardHexes.ts'
import { getLandRendererMode } from './landRendererTier.ts'
import {
  createEmptyHexClickHandler,
  createMapClickHandler,
} from './mapDisplayClickHandler.tsx'
import { MapHex3D } from './maphex/MapHex3D.tsx'
import EmptyHexes from './maphex/instance/EmptyHex.tsx'
import FluidCaps from './maphex/instance/FluidCap.tsx'
import SolidCaps from './maphex/instance/SolidCaps.tsx'
import LandHexInstanced from './models/LandHexInstanced.tsx'
import LandSubterrainInstanced, {
  getLandSubterrainInstanceData,
} from './models/LandSubterrainInstanced.tsx'
import ObjectiveMarkers3D from './models/ObjectiveMarkers3D.tsx'
import { getLandHexInstanceIDs } from './models/landHexInstances.ts'
import { ghostMapDuringVoidMatDrag } from './voidMatDragGhosting.ts'
import { lazyWithRetry } from '../utils/lazyWithRetry.ts'
import { UnsupportedOverlay } from './UnsupportedOverlay.tsx'
import { isPointerReleaseMoved } from '../utils/pointerGesture'
import { BirdsEyeAppearance } from './birdsEyeAppearance.tsx'
import {
  filterBirdsEyeIntersections,
  getBirdsEyeIntersectionPieceUID,
} from './birdsEyePicking.ts'
import type { GenericTerrainColorSettings } from './maphex/genericTerrainColors.ts'
import { BirdsEyeGridLines } from './BirdsEyeGridLines.tsx'
import { pickPieceAsPenMode } from '../hooks/useMiddleClickPickPenMode.tsx'
import { isGlyphBoardPiece } from '../data/startZoneVisibility.ts'
import { isVoidMatPieceID } from '../data/voidMat.ts'
import { PICK_PEN_MODE } from '../types.ts'
import { SymmetryGuideOverlay } from './SymmetryGuideOverlay.tsx'

// `?cells=1` only: the module is never loaded otherwise.
const WallCellsOverlay = isCellsOverlay
  ? lazyWithRetry(() => import('./debug/WallCellsOverlay.tsx'))
  : null
const FlatBirdsEyeGeometry = lazyWithRetry(() =>
  import('./FlatBirdsEyeGeometry.tsx').then((module) => ({
    default: module.FlatBirdsEyeGeometry,
  })),
)

function RightClickPieceCapture({
  boardHexes,
  onRightClickPiece,
  visibilityByUID,
}: {
  boardHexes: BoardHexes
  onRightClickPiece: (uid: string) => void
  visibilityByUID?: ReadonlyMap<string, BirdsEyeVisibility>
}) {
  const { camera, gl, scene } = useThree()
  const boardHexesRef = useRef(boardHexes)
  const onRightClickPieceRef = useRef(onRightClickPiece)
  const visibilityRef = useRef(visibilityByUID)
  boardHexesRef.current = boardHexes
  onRightClickPieceRef.current = onRightClickPiece
  visibilityRef.current = visibilityByUID

  useEffect(() => {
    const raycaster = new Raycaster()
    const pointer = new Vector2()
    const captureRightClickPiece = (event: PointerEvent) => {
      if (useBoundStore.getState().isPickingSymmetryCenter) return
      const isPickGesture =
        event.button === 0 && useBoundStore.getState().penMode === PICK_PEN_MODE
      if ((event.button !== 2 && !isPickGesture) || isPointerReleaseMoved())
        return
      const bounds = gl.domElement.getBoundingClientRect()
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      )
      camera.updateMatrixWorld()
      scene.updateMatrixWorld(true)
      raycaster.setFromCamera(pointer, camera)
      const rawIntersections = raycaster.intersectObject(scene, true)
      const lowerVoidPieceUIDs =
        isPickGesture && visibilityRef.current
          ? new Set(
              useBoundStore
                .getState()
                .boardPieces.filter((piece) =>
                  isVoidMatPieceID(piece.inventoryID),
                )
                .map((piece) => piece.uid),
            )
          : undefined
      const intersections = visibilityRef.current
        ? filterBirdsEyeIntersections(
            rawIntersections,
            event.pointerType === 'touch',
            lowerVoidPieceUIDs,
          )
        : rawIntersections
      let uid: string | undefined
      let markerUID: string | undefined
      let hitPoint: (typeof intersections)[number]['point'] | undefined
      for (const intersection of intersections) {
        hitPoint ??= intersection.point
        let object: (typeof intersection)['object'] | null = intersection.object
        while (object) {
          const candidateUID = object.userData.boardPieceUID
          const candidateMarkerUID = object.userData.objectiveMarkerUID
          if (typeof candidateMarkerUID === 'string')
            markerUID ??= candidateMarkerUID
          if (typeof candidateUID === 'string') {
            uid = candidateUID
            break
          }
          object = object.parent
        }
        uid ??= getBirdsEyeIntersectionPieceUID(intersection)
        if (uid || markerUID) break
      }

      if (
        !uid &&
        hitPoint &&
        [hitPoint.x, hitPoint.y, hitPoint.z].every(Number.isFinite)
      ) {
        const pointerHex = worldToCube(hitPoint.x, hitPoint.z)
        const nearestHex = Object.values(boardHexesRef.current)
          .filter(
            (hex) =>
              hex.q === pointerHex.q &&
              hex.r === pointerHex.r &&
              hex.boardPieceUID &&
              (!visibilityRef.current ||
                visibilityRef.current.get(hex.boardPieceUID) === 'current' ||
                visibilityRef.current.get(hex.boardPieceUID) === 'lower'),
          )
          .sort(
            (first, second) =>
              Number(
                visibilityRef.current?.get(second.boardPieceUID ?? '') ===
                  'current',
              ) -
                Number(
                  visibilityRef.current?.get(first.boardPieceUID ?? '') ===
                    'current',
                ) ||
              Math.abs(getBoardHex3DCoords(first).y - hitPoint.y) -
                Math.abs(getBoardHex3DCoords(second).y - hitPoint.y),
          )[0]
        uid = nearestHex?.boardPieceUID
      }
      if (isPickGesture) {
        window.setTimeout(() => {
          const state = useBoundStore.getState()
          if (state.penMode !== PICK_PEN_MODE) return
          if (
            markerUID &&
            state.isShowObjectiveMarkers &&
            state.hexMap.objectiveMarkers?.some(
              (marker) => marker.uid === markerUID,
            )
          ) {
            state.pickObjectiveMarkerAsPen(markerUID)
            endPick()
            return
          }
          if (!uid) {
            endPick()
            return
          }
          const boardPiece = state.boardPieces.find(
            (piece) => piece.uid === uid,
          )
          if (
            !boardPiece ||
            (!state.isShowGlyphs && isGlyphBoardPiece(boardPiece))
          ) {
            endPick()
            return
          }
          pickPieceAsPenMode(boardPiece.uid)
          endPick()
        }, 0)
      } else if (uid) onRightClickPieceRef.current(uid)
    }

    gl.domElement.addEventListener('pointerup', captureRightClickPiece, true)
    return () =>
      gl.domElement.removeEventListener(
        'pointerup',
        captureRightClickPiece,
        true,
      )
  }, [camera, gl, scene])

  return null
}

export default function MapDisplay3D({
  mapGroupRef,
  onRightClickPiece,
}: {
  mapGroupRef: React.RefObject<Group<Object3DEventMap>>
  onRightClickPiece?: (uid: string) => void
}) {
  const boardHexes = useBoundStore((s) => s.boardHexes)
  const boardPieces = useBoundStore((s) => s.boardPieces)
  const hexMap = useBoundStore((s) => s.hexMap)
  const unsupportedPieceUIDs = useBoundStore((s) => s.unsupportedPieceUIDs)
  const isBirdsEye = useBoundStore((s) => s.cameraMode === 'birdsEye')
  const birdsEyeLook = useBoundStore((s) => s.birdsEyeLook)
  const isFlatBirdsEye = isBirdsEye && birdsEyeLook === 'flatTiles'
  const onionSkin = useBoundStore((s) => s.isBirdsEyeOnionSkin)
  const isShowStartZones = useBoundStore((s) => s.isShowStartZones)
  const isShowGlyphs = useBoundStore((s) => s.isShowGlyphs)
  const dragPreview = useBoundStore((s) => s.dragPreview)
  const unsupportedUIDSet = useMemo(
    () => new Set(dragPreview?.unsupportedPieceUIDs ?? unsupportedPieceUIDs),
    [dragPreview?.unsupportedPieceUIDs, unsupportedPieceUIDs],
  )
  const dragGhostUIDSet = useMemo(() => {
    const uids = new Set(
      dragPreview?.members
        ? dragPreview.members
            .filter((member) => member.previewBp)
            .map((member) => member.uid)
        : dragPreview?.previewBp
          ? [dragPreview.uid]
          : [],
    )
    if (isFlatBirdsEye && dragPreview) {
      uids.add(dragPreview.uid)
      for (const member of dragPreview.members ?? []) uids.add(member.uid)
      for (const member of getDragSourcePreview()?.members ?? [])
        uids.add(member.uid)
    }
    return uids
  }, [dragPreview, isFlatBirdsEye])
  const motionUIDs = usePieceMotionUIDs()
  const arrivingUIDs = useArrivingUIDs()
  const inspection = useConflictInspection()
  const hiddenPieceUIDs = useMemo(
    () =>
      new Set([
        ...dragGhostUIDSet,
        ...motionUIDs,
        ...arrivingUIDs,
        ...(inspection?.pieces.map(({ piece }) => piece.uid) ?? []),
      ]),
    [dragGhostUIDSet, motionUIDs, arrivingUIDs, inspection?.pieces],
  )
  const infiniteContentBounds = useMemo(
    () => getInfiniteMapContentBounds(hexMap, boardPieces),
    [hexMap, boardPieces],
  )
  const boardHexesArr = useMemo(
    () => Object.values(boardHexes).sort((a, b) => a.altitude - b.altitude),
    [boardHexes],
  )
  const penMode = useBoundStore((s) => s.penMode)
  const paintTile = useBoundStore((s) => s.paintTile)
  const pieceSize = useBoundStore((s) => s.pieceSize)
  const penModeRotation = useBoundStore((s) => s.penModeRotation)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
  const displayedLevelsByUID = useMemo(
    () =>
      isBirdsEye
        ? getBirdsEyeDisplayedLevels({ boardHexes, boardPieces })
        : undefined,
    [boardHexes, boardPieces, isBirdsEye],
  )
  const visibilityByUID = useMemo(
    () =>
      displayedLevelsByUID
        ? new Map(
            [...displayedLevelsByUID].map(([uid, level]) => [
              uid,
              classifyBirdsEyeLevel(level, viewingLevel, onionSkin),
            ]),
          )
        : undefined,
    [displayedLevelsByUID, onionSkin, viewingLevel],
  )
  const effectiveGraphicsTier = useBoundStore((s) => s.effectiveGraphicsTier)
  const genericSolidCapColor = useBoundStore((s) => s.genericSolidCapColor)
  const genericSolidSideColor = useBoundStore((s) => s.genericSolidSideColor)
  const genericFluidCapColor = useBoundStore((s) => s.genericFluidCapColor)
  const genericFluidSideColor = useBoundStore((s) => s.genericFluidSideColor)
  const toggleSelectedPieceID = useBoundStore((s) => s.toggleSelectedPieceID)
  const toggleHoveredPieceID = useBoundStore((s) => s.toggleHoveredPieceID)
  const toggleHoveredHex = useBoundStore((s) => s.toggleHoveredHex)
  const addObjectiveMarker = useBoundStore((s) => s.addObjectiveMarker)
  const objectiveMarkerMapHexIDs = useMemo(
    () => mapTableHexes(hexMap),
    [hexMap],
  )
  const isTakingPicture = useBoundStore((s) => s.isTakingPicture)
  const isShowInfiniteGrid = useBoundStore((s) => s.isShowInfiniteGrid)
  const isHideTableTop = useBoundStore((s) => s.isHideTableTop)
  const pictureCaptureOptions = useBoundStore((s) => s.pictureCaptureOptions)
  const transparentPictureBackground = useBoundStore(
    (s) => s.lookSettings.transparentPictureBackground,
  )
  const hideGridForTransparentCapture =
    isTakingPicture &&
    (pictureCaptureOptions?.transparentBackground ??
      transparentPictureBackground)
  const dragPreviewUID = useBoundStore((s) => s.dragPreview?.uid)
  const ghostOtherPieces = isVoidMatDragging() && !!dragPreviewUID
  const landRendererMode = getLandRendererMode(
    effectiveGraphicsTier,
    isPerHexLandOverride,
  )
  const isPerHexLand = landRendererMode === 'per-hex'
  const previousLandRendererMode = useRef(landRendererMode)
  useMiddleClickPickPenMode()

  useLayoutEffect(() => {
    if (!ghostOtherPieces) return
    const mapGroup = mapGroupRef.current
    if (!mapGroup) return
    return ghostMapDuringVoidMatDrag(mapGroup)
  }, [ghostOtherPieces, mapGroupRef])

  useEffect(() => {
    if (previousLandRendererMode.current === landRendererMode) return
    previousLandRendererMode.current = landRendererMode
    toggleHoveredPieceID('')
    toggleHoveredHex(undefined)
    clearLastPointerWorldPoint()
  }, [landRendererMode, toggleHoveredHex, toggleHoveredPieceID])

  const genericColors = useMemo(
    () => ({
      genericSolidCapColor,
      genericSolidSideColor,
      genericFluidCapColor,
      genericFluidSideColor,
    }),
    [
      genericFluidCapColor,
      genericFluidSideColor,
      genericSolidCapColor,
      genericSolidSideColor,
    ],
  )
  const perHexLandIDs = useMemo(
    () =>
      new Set(
        isPerHexLand && !isBirdsEye
          ? getLandHexInstanceIDs(
              boardHexes,
              boardPieces,
              viewingLevel,
              hiddenPieceUIDs,
            )
          : [],
      ),
    [
      boardHexes,
      boardPieces,
      viewingLevel,
      isPerHexLand,
      isBirdsEye,
      hiddenPieceUIDs,
    ],
  )
  const instanceBoardHexes = getInstanceBoardHexes(
    boardHexes,
    boardHexesArr,
    isTakingPicture,
    viewingLevel,
    perHexLandIDs,
    hiddenPieceUIDs,
  )
  const landSubterrainData =
    isPerHexLand || isBirdsEye
      ? []
      : getLandSubterrainInstanceData(
          boardPieces,
          boardHexes,
          viewingLevel,
          hiddenPieceUIDs,
        )

  // Stable, so that an unchanged hex or piece is not redrawn for it.
  const onPointerUpPaintPiece = useStableCallback(
    createMapClickHandler({
      addObjectiveMarker,
      boardHexes,
      boardPieces,
      hexMap,
      objectiveMarkerMapHexIDs,
      paintTile,
      penMode,
      penModeRotation,
      pieceSize,
      toggleSelectedPieceID,
    }),
  )
  const onClickEmptyHex = useStableCallback(
    createEmptyHexClickHandler({ penMode, toggleSelectedPieceID }),
  )

  const { length, width } = getBoardHexesRectangularMapDimensions(boardHexes)
  return (
    <>
      {onRightClickPiece && (
        <RightClickPieceCapture
          boardHexes={boardHexes}
          onRightClickPiece={onRightClickPiece}
          visibilityByUID={visibilityByUID}
        />
      )}
      <TableSurfaceMesh
        width={width}
        length={length}
        contentBounds={infiniteContentBounds}
      />
      {hexMap.shape === 'infinite' && (
        <InfiniteTablePickSurface
          onPointerUpPaintPiece={onPointerUpPaintPiece}
          onClickEmptyHex={onClickEmptyHex}
          visibilityByUID={visibilityByUID}
        />
      )}
      {(hexMap.shape === 'infinite' || isShowInfiniteGrid) &&
        !isHideTableTop &&
        !hideGridForTransparentCapture && <InfiniteGrid />}
      <group ref={mapGroupRef}>
        <SymmetryGuideOverlay />
        <PiecePreview />
        <ObjectiveMarkerPlacementPreview />
        <OperationPiecePreviews />
        <DragPreview3D />
        <PieceMotionLayer
          isBirdsEye={isBirdsEye}
          isFlatBirdsEye={isFlatBirdsEye}
          isPerHexLand={isPerHexLand}
          viewingLevel={viewingLevel}
          genericColors={genericColors}
          visibilityByUID={visibilityByUID}
          isShowStartZones={isShowStartZones}
          isShowGlyphs={isShowGlyphs}
          onPointerUpPaintPiece={onPointerUpPaintPiece}
        />
        {isBirdsEye && displayedLevelsByUID && (
          <BirdsEyeGridLines
            boardHexes={boardHexes}
            flatPieces={isFlatBirdsEye ? boardPieces : undefined}
            displayedLevels={displayedLevelsByUID}
            viewingLevel={viewingLevel}
            includeEmptyTable={hexMap.shape !== 'infinite' && !isHideTableTop}
            enabled={!hideGridForTransparentCapture}
          />
        )}
        {typeof getComputedStyle !== 'undefined' && (
          <>
            <PieceOutlineLayer
              flat={isFlatBirdsEye}
              visibility={visibilityByUID}
            />
            <UnsupportedOverlay
              unsupportedUIDs={unsupportedUIDSet}
              flat={isFlatBirdsEye}
              visibility={visibilityByUID}
            />
          </>
        )}
        {WallCellsOverlay && (
          <Suspense fallback={null}>
            <WallCellsOverlay />
          </Suspense>
        )}
        <EmptyHexes
          boardHexArr={
            hexMap.shape === 'infinite' ? [] : instanceBoardHexes.emptyHexCaps
          }
          onPointerUp={onPointerUpPaintPiece}
          onClick={onClickEmptyHex}
        />
        {!isBirdsEye && (
          <SolidCaps
            boardHexArr={instanceBoardHexes.solidHexCaps}
            onPointerUp={onPointerUpPaintPiece}
          />
        )}
        {!isBirdsEye && (
          <FluidCaps
            boardHexArr={instanceBoardHexes.fluidHexCaps}
            onPointerUp={onPointerUpPaintPiece}
          />
        )}
        {!isBirdsEye && <ObjectiveMarkers3D />}
        {!isBirdsEye && (
          <Suspense fallback={null}>
            {isPerHexLand ? (
              <LandHexInstanced
                boardHexes={boardHexes}
                boardPieces={boardPieces}
                viewingLevel={viewingLevel}
                genericColors={genericColors}
                hiddenPieceUIDs={hiddenPieceUIDs}
                onPointerUpPaintPiece={onPointerUpPaintPiece}
              />
            ) : (
              <LandSubterrainInstanced data={landSubterrainData} />
            )}
          </Suspense>
        )}
        {!isBirdsEye &&
          boardPieces
            .filter((bp) => !hiddenPieceUIDs.has(bp.uid))
            .map((bp) => (
              <group key={bp.uid} userData={{ boardPieceUID: bp.uid }}>
                <MapBoardPiece3D
                  bp={bp}
                  onPointerUpPaintPiece={onPointerUpPaintPiece}
                />
              </group>
            ))}
        {!isBirdsEye &&
          boardHexesArr
            .filter((bh) => !hiddenPieceUIDs.has(bh.boardPieceUID ?? ''))
            .map((bh) => (
              <group key={bh.id} userData={{ boardPieceUID: bh.boardPieceUID }}>
                <MapHex3D
                  boardHex={bh}
                  onPointerUpPaintPiece={onPointerUpPaintPiece}
                />
              </group>
            ))}
        {visibilityByUID && (
          <BirdsEyeMapGeometry
            boardHexes={boardHexes}
            boardPieces={boardPieces}
            displayedLevelsByUID={displayedLevelsByUID}
            visibilityByUID={visibilityByUID}
            viewingLevel={viewingLevel}
            onionSkin={onionSkin}
            suspendAppearance={ghostOtherPieces}
            isPerHexLand={isPerHexLand}
            isFlatLook={isFlatBirdsEye}
            genericColors={genericColors}
            hiddenPieceUIDs={hiddenPieceUIDs}
            isShowStartZones={isShowStartZones}
            isShowGlyphs={isShowGlyphs}
            onPointerUpPaintPiece={onPointerUpPaintPiece}
          />
        )}
      </group>
    </>
  )
}

function BirdsEyeMapGeometry({
  boardHexes,
  boardPieces,
  displayedLevelsByUID,
  visibilityByUID,
  viewingLevel,
  onionSkin,
  suspendAppearance,
  isPerHexLand,
  isFlatLook,
  genericColors,
  hiddenPieceUIDs,
  isShowStartZones,
  isShowGlyphs,
  onPointerUpPaintPiece,
}: {
  boardHexes: BoardHexes
  boardPieces: BoardPiece[]
  displayedLevelsByUID: ReadonlyMap<string, number> | undefined
  visibilityByUID: ReadonlyMap<string, BirdsEyeVisibility>
  viewingLevel: number
  onionSkin: boolean
  suspendAppearance: boolean
  isPerHexLand: boolean
  isFlatLook: boolean
  genericColors: GenericTerrainColorSettings
  hiddenPieceUIDs: ReadonlySet<string>
  isShowStartZones: boolean
  isShowGlyphs: boolean
  onPointerUpPaintPiece: React.ComponentProps<
    typeof MapHex3D
  >['onPointerUpPaintPiece']
}) {
  const groups = useMemo(() => {
    return partitionBirdsEyeGeometry(
      boardHexes,
      boardPieces,
      visibilityByUID,
      displayedLevelsByUID,
      viewingLevel,
    )
  }, [
    boardHexes,
    boardPieces,
    displayedLevelsByUID,
    visibilityByUID,
    viewingLevel,
  ])
  const objectiveMarkers = useBoundStore((s) => s.hexMap.objectiveMarkers)
  // A marker above can be the only thing at its distance.
  const ghostGroups = new Map(groups.ghostsByDistance)
  for (const marker of objectiveMarkers ?? []) {
    const distance = marker.anchor.altitude - viewingLevel
    if (distance <= 0) continue
    const bucket = getBirdsEyeGhostDistanceBucket(distance)
    if (!ghostGroups.has(bucket)) {
      ghostGroups.set(bucket, { pieces: [], hexes: {} })
    }
  }
  const renderGroups: Array<{
    visibility: Exclude<BirdsEyeVisibility, 'hidden'>
    pieces: BoardPiece[]
    hexes: BoardHexes
    opacity?: number
    ghostDistance?: number
  }> = [
    { visibility: 'lower', ...groups.lower },
    { visibility: 'current', ...groups.current },
    ...(onionSkin
      ? [...ghostGroups].map(([distance, group]) => ({
          visibility: 'ghost' as const,
          ...group,
          opacity: getBirdsEyeGhostOpacity(distance),
          ghostDistance: distance,
        }))
      : []),
  ]

  return (
    <>
      {renderGroups.map(
        ({ visibility, pieces, hexes, opacity, ghostDistance }) => {
          const hexArray = Object.values(hexes).sort(
            (a, b) => a.altitude - b.altitude,
          )
          const ids = new Set(
            isPerHexLand && !isFlatLook
              ? getLandHexInstanceIDs(hexes, pieces, Infinity, hiddenPieceUIDs)
              : [],
          )
          const instances = getInstanceBoardHexes(
            hexes,
            hexArray,
            false,
            Infinity,
            ids,
            hiddenPieceUIDs,
          )
          const subterrain = isPerHexLand
            ? []
            : getLandSubterrainInstanceData(
                pieces,
                hexes,
                Infinity,
                hiddenPieceUIDs,
              )
          return (
            <BirdsEyeAppearance
              key={`${visibility}-${opacity ?? ''}`}
              visibility={visibility}
              opacity={opacity}
              enabled={!suspendAppearance}
            >
              <ObjectiveMarkers3D
                birdsEyeVisibility={visibility}
                ghostDistance={ghostDistance}
              />
              {isFlatLook ? (
                <>
                  <Suspense fallback={null}>
                    <FlatBirdsEyeGeometry
                      boardHexes={hexes}
                      pickBoardHexes={boardHexes}
                      pieces={pieces}
                      visibility={visibility}
                      hiddenPieceUIDs={hiddenPieceUIDs}
                      isShowStartZones={isShowStartZones}
                      isShowGlyphs={isShowGlyphs}
                      onPointerUpPaintPiece={onPointerUpPaintPiece}
                    />
                  </Suspense>
                  <SolidCaps
                    boardHexArr={instances.solidHexCaps}
                    onPointerUp={onPointerUpPaintPiece}
                    showAll
                    hitTestOnly
                  />
                  <FluidCaps
                    boardHexArr={instances.fluidHexCaps}
                    onPointerUp={onPointerUpPaintPiece}
                    showAll
                    hitTestOnly
                  />
                  {pieces
                    .filter((piece) => {
                      const recipe = getFlatTileRecipe(piece.inventoryID)
                      return (
                        !hiddenPieceUIDs.has(piece.uid) &&
                        // Drawn as its real self, with its own hit target.
                        !isVoidMatPieceID(piece.inventoryID) &&
                        recipe !== undefined &&
                        recipe.coverage !== 'none'
                      )
                    })
                    .map((bp) => (
                      <MapBoardPiece3D
                        key={bp.uid}
                        bp={bp}
                        forceVisible
                        hitTestOnly
                        onPointerUpPaintPiece={onPointerUpPaintPiece}
                      />
                    ))}
                  {hexArray
                    .filter(
                      (bh) => !hiddenPieceUIDs.has(bh.boardPieceUID ?? ''),
                    )
                    .map((bh) => (
                      <MapHex3D
                        key={bh.id}
                        boardHex={bh}
                        forceVisible
                        hitTestOnly
                        onPointerUpPaintPiece={onPointerUpPaintPiece}
                      />
                    ))}
                </>
              ) : (
                <>
                  <SolidCaps
                    boardHexArr={instances.solidHexCaps}
                    onPointerUp={onPointerUpPaintPiece}
                    showAll
                  />
                  <FluidCaps
                    boardHexArr={instances.fluidHexCaps}
                    onPointerUp={onPointerUpPaintPiece}
                    showAll
                  />
                  <Suspense fallback={null}>
                    {isPerHexLand ? (
                      <LandHexInstanced
                        boardHexes={hexes}
                        boardPieces={pieces}
                        viewingLevel={Infinity}
                        genericColors={genericColors}
                        hiddenPieceUIDs={hiddenPieceUIDs}
                        onPointerUpPaintPiece={onPointerUpPaintPiece}
                      />
                    ) : (
                      <LandSubterrainInstanced data={subterrain} />
                    )}
                  </Suspense>
                  {pieces
                    .filter((bp) => !hiddenPieceUIDs.has(bp.uid))
                    .map((bp) => (
                      <MapBoardPiece3D
                        key={bp.uid}
                        bp={bp}
                        forceVisible
                        onPointerUpPaintPiece={onPointerUpPaintPiece}
                      />
                    ))}
                  {hexArray
                    .filter(
                      (bh) => !hiddenPieceUIDs.has(bh.boardPieceUID ?? ''),
                    )
                    .map((bh) => (
                      <MapHex3D
                        key={bh.id}
                        boardHex={bh}
                        forceVisible
                        onPointerUpPaintPiece={onPointerUpPaintPiece}
                      />
                    ))}
                </>
              )}
            </BirdsEyeAppearance>
          )
        },
      )}
    </>
  )
}
