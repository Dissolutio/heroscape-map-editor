import { useThree } from '@react-three/fiber'
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type React from 'react'
import { type Group, type Object3DEventMap, Raycaster, Vector2 } from 'three'
import { worldToCube } from '../data/dragMove.ts'
import { mapTableHexes } from '../data/fitMapToPieces.ts'
import { getUnsupportedObstacleUIDs } from '../data/unsupportedPieces.ts'
import { isCellsOverlay, isPerHexLandOverride } from '../e2e/isE2E.ts'
import { useMiddleClickPickPenMode } from '../hooks/useMiddleClickPickPenMode.tsx'
import useBoundStore from '../store/store.ts'
import type { BoardHex, BoardHexes } from '../types.ts'
import {
  getBoardHex3DCoords,
  getBoardHexesRectangularMapDimensions,
} from '../utils/map-utils.ts'
import { MapBoardPiece3D } from './MapBoardPiece3D.tsx'
import { isVoidMatDragging } from './drag/dragController.ts'
import ObjectiveMarkerPlacementPreview from './ObjectiveMarkerPlacementPreview.tsx'
import { OperationPiecePreviews } from './OperationPiecePreviews.tsx'
import PiecePreview from './PiecePreview.tsx'
import { TableSurfaceMesh } from './TableSurfaceMesh.tsx'
import { DragPreview3D } from './drag/DragPreview3D.tsx'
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

// `?cells=1` only: the module is never loaded otherwise.
const WallCellsOverlay = isCellsOverlay
  ? lazyWithRetry(() => import('./debug/WallCellsOverlay.tsx'))
  : null

function RightClickPieceCapture({
  boardHexes,
  onRightClickPiece,
}: {
  boardHexes: BoardHexes
  onRightClickPiece: (uid: string) => void
}) {
  const { camera, gl, scene } = useThree()
  const boardHexesRef = useRef(boardHexes)
  const onRightClickPieceRef = useRef(onRightClickPiece)
  boardHexesRef.current = boardHexes
  onRightClickPieceRef.current = onRightClickPiece

  useEffect(() => {
    const raycaster = new Raycaster()
    const pointer = new Vector2()
    const captureRightClickPiece = (event: PointerEvent) => {
      if (event.button !== 2 || isPointerReleaseMoved()) return
      const bounds = gl.domElement.getBoundingClientRect()
      pointer.set(
        ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
        -((event.clientY - bounds.top) / bounds.height) * 2 + 1,
      )
      camera.updateMatrixWorld()
      scene.updateMatrixWorld(true)
      raycaster.setFromCamera(pointer, camera)
      const intersections = raycaster.intersectObject(scene, true)
      let uid: string | undefined
      let hitPoint: (typeof intersections)[number]['point'] | undefined
      for (const intersection of intersections) {
        hitPoint ??= intersection.point
        let object: (typeof intersection)['object'] | null = intersection.object
        while (object) {
          const candidateUID = object.userData.boardPieceUID
          if (typeof candidateUID === 'string') {
            uid = candidateUID
            break
          }
          object = object.parent
        }
        if (uid) break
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
              hex.boardPieceUID,
          )
          .sort(
            (first, second) =>
              Math.abs(getBoardHex3DCoords(first).y - hitPoint.y) -
              Math.abs(getBoardHex3DCoords(second).y - hitPoint.y),
          )[0]
        uid = nearestHex?.boardPieceUID
      }
      if (uid) onRightClickPieceRef.current(uid)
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
  const unsupportedPieceUIDs = useBoundStore((s) => s.unsupportedPieceUIDs)
  const isBirdsEye = useBoundStore((s) => s.cameraMode === 'birdsEye')
  const dragPreview = useBoundStore((s) => s.dragPreview)
  const unsupportedUIDSet = useMemo(
    () =>
      new Set([
        ...(dragPreview?.unsupportedPieceUIDs ?? unsupportedPieceUIDs),
        ...(isBirdsEye
          ? getUnsupportedObstacleUIDs({ boardHexes, boardPieces })
          : []),
      ]),
    [
      boardHexes,
      boardPieces,
      dragPreview?.unsupportedPieceUIDs,
      isBirdsEye,
      unsupportedPieceUIDs,
    ],
  )
  const dragUIDSet = useMemo(
    () =>
      new Set(
        dragPreview?.members?.map((member) => member.uid) ??
          (dragPreview ? [dragPreview.uid] : []),
      ),
    [dragPreview],
  )
  const hexMap = useBoundStore((s) => s.hexMap)
  const boardHexesArr = Object.values(boardHexes).sort(
    (a, b) => a.altitude - b.altitude,
  )
  const penMode = useBoundStore((s) => s.penMode)
  const paintTile = useBoundStore((s) => s.paintTile)
  const pieceSize = useBoundStore((s) => s.pieceSize)
  const penModeRotation = useBoundStore((s) => s.penModeRotation)
  const viewingLevel = useBoundStore((s) => s.viewingLevel)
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
        isPerHexLand
          ? getLandHexInstanceIDs(boardHexes, boardPieces, viewingLevel)
          : [],
      ),
    [boardHexes, boardPieces, viewingLevel, isPerHexLand],
  )
  const instanceBoardHexes = getInstanceBoardHexes(
    boardHexes,
    boardHexesArr,
    isTakingPicture,
    viewingLevel,
    perHexLandIDs,
  )
  const landSubterrainData = isPerHexLand
    ? []
    : getLandSubterrainInstanceData(boardPieces, boardHexes, viewingLevel)

  const onPointerUpPaintPiece = createMapClickHandler({
    addObjectiveMarker,
    boardHexes,
    boardPieces,
    objectiveMarkerMapHexIDs,
    paintTile,
    penMode,
    penModeRotation,
    pieceSize,
    toggleSelectedPieceID,
  })
  const onClickEmptyHex = createEmptyHexClickHandler({
    penMode,
    toggleSelectedPieceID,
  })

  const { length, width } = getBoardHexesRectangularMapDimensions(boardHexes)
  return (
    <>
      {onRightClickPiece && (
        <RightClickPieceCapture
          boardHexes={boardHexes}
          onRightClickPiece={onRightClickPiece}
        />
      )}
      <TableSurfaceMesh width={width} length={length} />
      <group ref={mapGroupRef}>
        <PiecePreview />
        <ObjectiveMarkerPlacementPreview />
        <OperationPiecePreviews />
        <DragPreview3D />
        <UnsupportedOverlay />
        {WallCellsOverlay && (
          <Suspense fallback={null}>
            <WallCellsOverlay />
          </Suspense>
        )}
        <EmptyHexes
          boardHexArr={instanceBoardHexes.emptyHexCaps}
          onPointerUp={onPointerUpPaintPiece}
          onClick={onClickEmptyHex}
        />
        <SolidCaps
          boardHexArr={instanceBoardHexes.solidHexCaps}
          onPointerUp={onPointerUpPaintPiece}
        />
        <FluidCaps
          boardHexArr={instanceBoardHexes.fluidHexCaps}
          onPointerUp={onPointerUpPaintPiece}
        />
        <ObjectiveMarkers3D />
        <Suspense fallback={null}>
          {isPerHexLand ? (
            <LandHexInstanced
              boardHexes={boardHexes}
              boardPieces={boardPieces}
              viewingLevel={viewingLevel}
              genericColors={genericColors}
              onPointerUpPaintPiece={onPointerUpPaintPiece}
            />
          ) : (
            <LandSubterrainInstanced data={landSubterrainData} />
          )}
        </Suspense>
        {boardPieces.map((bp) => {
          return (
            <MapBoardPiece3D
              key={bp.uid}
              bp={bp}
              isUnsupported={
                unsupportedUIDSet.has(bp.uid) && !dragUIDSet.has(bp.uid)
              }
              onPointerUpPaintPiece={onPointerUpPaintPiece}
            />
          )
        })}
        {boardHexesArr.map((bh) => {
          return (
            <MapHex3D
              key={bh.id}
              boardHex={bh}
              onPointerUpPaintPiece={onPointerUpPaintPiece}
            />
          )
        })}
      </group>
    </>
  )
}
