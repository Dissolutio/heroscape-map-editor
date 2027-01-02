import { useArrivingUIDs } from '../arrivingPieces'
import { useConflictInspection } from '../conflictInspection'
import { endPick } from '../../controls/buildDock/choosePiece'
import { Billboard, Text } from '@react-three/drei'
import type { ThreeEvent } from '@react-three/fiber'
import { useMemo } from 'react'
import { Path, Shape } from 'three'
import { shouldRenderObjectiveMarker } from '../../data/objectiveMarkerVisibility'
import {
  classifyBirdsEyeLevel,
  getBirdsEyeGhostDistanceBucket,
  type BirdsEyeVisibility,
} from '../../data/birdsEyeVisibility'
import type { ObjectiveMarker } from '../../data/objectiveMarkers'
import { getOverlayLevel } from '../../data/overlayLevels'
import useBoundStore from '../../store/store'
import { PICK_PEN_MODE, SELECT_PEN_MODE } from '../../types'
import { HEXGRID_HEX_RADIUS } from '../../utils/constants'
import { didLastPointerGestureMove } from '../../utils/pointerGesture'
import { pressObjectiveMarkerForDrag } from '../drag/objectiveMarkerDragController'
import {
  type ObjectiveMarker3DPosition,
  getObjectiveMarker3DPosition,
  getObjectiveMarker3DTextTransform,
  getObjectiveMarkerOutlinePoints,
  getObjectiveMarkerShapeOptions,
  getObjectiveMarkerTextFontSize,
  isObjectiveMarkerVisibleAtLevel,
} from './objectiveMarker3D'

const EMPTY_MARKERS: ObjectiveMarker[] = []
const MARKER_SHAPE_OPTIONS = getObjectiveMarkerShapeOptions()
const OBJECTIVE_MARKER_EXTRUSION_DEPTH = 0.025

function makeMarkerShape(
  markerSize: ObjectiveMarker['size'],
  hexScale: number,
  bridgeWidthRatio: number,
  bridgeOverlap: number,
  outlineScale = 1,
) {
  const points = getObjectiveMarkerOutlinePoints(
    markerSize,
    {
      hexScale,
      bridgeWidthRatio,
      bridgeOverlap,
    },
    markerSize === 1 ? hexScale : undefined,
  )
  const shape = new Shape()
  const [first, ...rest] = points
  if (!first) return shape
  shape.moveTo(first.x * outlineScale, first.z * outlineScale)
  for (const { x, z } of rest) {
    shape.lineTo(x * outlineScale, z * outlineScale)
  }
  shape.closePath()
  return shape
}

function makeSelectionRingShape(markerSize: ObjectiveMarker['size']) {
  const markerRadius = markerSize === 1 ? 0.76 : MARKER_SHAPE_OPTIONS.hexScale
  const outer = makeMarkerShape(
    markerSize,
    markerRadius,
    MARKER_SHAPE_OPTIONS.bridgeWidthRatio,
    MARKER_SHAPE_OPTIONS.bridgeOverlap,
    1.14,
  )
  const innerPoints = getObjectiveMarkerOutlinePoints(
    markerSize,
    {
      ...MARKER_SHAPE_OPTIONS,
      hexScale: markerRadius,
    },
    markerSize === 1 ? markerRadius : undefined,
  )
    .map(({ x, z }) => ({ x: x * 1.04, z: z * 1.04 }))
    .reverse()
  const hole = new Path()
  const [first, ...rest] = innerPoints
  if (first) {
    hole.moveTo(first.x, first.z)
    for (const { x, z } of rest) hole.lineTo(x, z)
    hole.closePath()
    outer.holes.push(hole)
  }
  return outer
}

export default function ObjectiveMarkers3D({
  birdsEyeVisibility,
  ghostDistance,
}: {
  birdsEyeVisibility?: Exclude<BirdsEyeVisibility, 'hidden'>
  /** Only the ghosts in this fade group, so each marker is drawn once. */
  ghostDistance?: number
}) {
  const inspection = useConflictInspection()
  const arrivingUIDs = useArrivingUIDs()
  const markers = useBoundStore((state) => state.hexMap.objectiveMarkers)
  const draggingMarkerUID = useBoundStore((state) =>
    state.cameraMode === 'birdsEye' && state.birdsEyeLook === 'flatTiles'
      ? state.objectiveMarkerDragPreview?.marker.uid
      : undefined,
  )
  const boardHexes = useBoundStore((state) => state.boardHexes)
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const conflictedPieceUIDs = useBoundStore(
    (state) => state.conflictedPieceUIDs,
  )
  const viewingLevel = useBoundStore((state) => state.viewingLevel)
  const isShowObjectiveMarkers = useBoundStore(
    (state) => state.isShowObjectiveMarkers,
  )
  const faceCamera = useBoundStore(
    (state) => state.isObjectiveMarkerNumbersFaceCamera,
  )

  return (
    <>
      {shouldRenderObjectiveMarker(isShowObjectiveMarkers) &&
        (markers ?? EMPTY_MARKERS).map((marker) => {
          if (marker.uid === draggingMarkerUID || arrivingUIDs.has(marker.uid))
            return null
          if (
            inspection?.pieces.some((item) => item.marker?.uid === marker.uid)
          )
            return null
          if (
            birdsEyeVisibility
              ? classifyBirdsEyeLevel(
                  getOverlayLevel(marker.anchor.altitude),
                  viewingLevel,
                  true,
                ) !== birdsEyeVisibility
              : !isObjectiveMarkerVisibleAtLevel(marker, viewingLevel)
          ) {
            return null
          }
          if (
            ghostDistance !== undefined &&
            getBirdsEyeGhostDistanceBucket(
              getOverlayLevel(marker.anchor.altitude) - viewingLevel,
            ) !== ghostDistance
          ) {
            return null
          }
          const position = getObjectiveMarker3DPosition(
            marker,
            boardHexes,
            boardPieces,
          )
          if (!position) return null
          return (
            <ObjectiveMarkerToken
              key={marker.uid}
              marker={marker}
              position={position}
              faceCamera={faceCamera}
              isConflicted={conflictedPieceUIDs.includes(marker.uid)}
            />
          )
        })}
    </>
  )
}

export function InspectionObjectiveMarker({
  marker,
}: {
  marker: ObjectiveMarker
}) {
  const boardHexes = useBoundStore((state) => state.boardHexes)
  const boardPieces = useBoundStore((state) => state.boardPieces)
  const position = getObjectiveMarker3DPosition(marker, boardHexes, boardPieces)
  if (!position) return null
  return (
    <ObjectiveMarkerToken
      marker={marker}
      position={position}
      faceCamera={false}
      isConflicted
      presentationOnly
    />
  )
}

export function ObjectiveMarkerToken({
  marker,
  position,
  faceCamera,
  isConflicted,
  presentationOnly = false,
  isDragPreview = false,
}: {
  marker: ObjectiveMarker
  position: ObjectiveMarker3DPosition
  faceCamera: boolean
  isConflicted: boolean
  presentationOnly?: boolean
  isDragPreview?: boolean
}) {
  const selectedUID = useBoundStore((state) => state.selectedObjectiveMarkerUID)
  const setSelectedObjectiveMarkerUID = useBoundStore(
    (state) => state.setSelectedObjectiveMarkerUID,
  )
  const setHoveredObjectiveMarkerUID = useBoundStore(
    (state) => state.setHoveredObjectiveMarkerUID,
  )
  const toggleSelectedPieceID = useBoundStore(
    (state) => state.toggleSelectedPieceID,
  )
  const isSelected = !presentationOnly && selectedUID === marker.uid
  const background = marker.style === 'black' ? '#111111' : '#ffffff'
  const foreground = marker.style === 'black' ? '#ffffff' : '#111111'
  const text = useMemo(
    () =>
      marker.content.kind === 'number'
        ? String(marker.content.value)
        : marker.content.value,
    [marker.content],
  )
  const fontSize = getObjectiveMarkerTextFontSize(marker)
  const textTransform = getObjectiveMarker3DTextTransform(
    marker,
    position,
    faceCamera,
  )
  const borderShape = useMemo(
    () =>
      makeMarkerShape(
        marker.size,
        marker.size === 1 ? 0.76 : MARKER_SHAPE_OPTIONS.hexScale,
        MARKER_SHAPE_OPTIONS.bridgeWidthRatio,
        MARKER_SHAPE_OPTIONS.bridgeOverlap,
      ),
    [marker.size],
  )
  const faceShape = useMemo(
    () =>
      makeMarkerShape(
        marker.size,
        marker.size === 1 ? 0.76 * 0.92 : MARKER_SHAPE_OPTIONS.hexScale * 0.92,
        MARKER_SHAPE_OPTIONS.bridgeWidthRatio,
        MARKER_SHAPE_OPTIONS.bridgeOverlap * 0.92,
      ),
    [marker.size],
  )
  const selectionShape = useMemo(
    () => makeSelectionRingShape(marker.size),
    [marker.size],
  )
  const label = (
    <Text
      userData={{
        objectiveMarkerTextUID: marker.uid,
        isBillboard: textTransform.isBillboard,
      }}
      font="/fonts/Inter_18pt-Bold.ttf"
      fontSize={fontSize}
      maxWidth={HEXGRID_HEX_RADIUS * 2.2}
      anchorX="center"
      anchorY={textTransform.isBillboard ? 'bottom' : 'middle'}
      textAlign="center"
      color={foreground}
      raycast={() => null}
      castShadow={false}
    >
      {text}
    </Text>
  )
  const handlePointerUp = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation()
    if (event.button !== 0 || didLastPointerGestureMove(event.button)) return
    const state = useBoundStore.getState()
    if (state.penMode === PICK_PEN_MODE) {
      state.pickObjectiveMarkerAsPen(marker.uid)
      endPick()
      return
    }
    toggleSelectedPieceID('')
    setSelectedObjectiveMarkerUID(marker.uid)
    if (state.penMode !== SELECT_PEN_MODE) {
      state.togglePenMode(SELECT_PEN_MODE)
    }
  }

  return (
    <>
      <group
        position={textTransform.groupPosition}
        rotation={textTransform.groupRotation}
        userData={
          isDragPreview
            ? { objectiveMarkerPreviewUID: marker.uid }
            : { objectiveMarkerUID: marker.uid }
        }
      >
        <mesh
          position={[0, -0.0125, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={presentationOnly ? () => undefined : undefined}
          onPointerDown={(event) =>
            pressObjectiveMarkerForDrag(event, marker.uid)
          }
          onPointerOver={() => setHoveredObjectiveMarkerUID(marker.uid)}
          onPointerOut={() => {
            if (
              useBoundStore.getState().hoveredObjectiveMarkerUID === marker.uid
            ) {
              setHoveredObjectiveMarkerUID(null)
            }
          }}
          onPointerUp={handlePointerUp}
          castShadow={false}
          receiveShadow={false}
        >
          <extrudeGeometry
            args={[
              borderShape,
              { depth: OBJECTIVE_MARKER_EXTRUSION_DEPTH, bevelEnabled: false },
            ]}
          />
          <meshBasicMaterial
            color={isConflicted ? '#f44336' : foreground}
            toneMapped={false}
          />
        </mesh>
        <mesh
          position={[0, 0.0015, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          userData={{ objectiveMarkerFaceUID: marker.uid }}
          raycast={() => null}
          castShadow={false}
          receiveShadow={false}
        >
          <extrudeGeometry
            args={[
              faceShape,
              { depth: OBJECTIVE_MARKER_EXTRUSION_DEPTH, bevelEnabled: false },
            ]}
          />
          <meshBasicMaterial color={background} toneMapped={false} />
        </mesh>
        <mesh
          position={[0, 0.026, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          raycast={() => null}
          renderOrder={40}
          visible={isSelected}
          castShadow={false}
          receiveShadow={false}
        >
          <extrudeGeometry
            args={[
              selectionShape,
              { depth: OBJECTIVE_MARKER_EXTRUSION_DEPTH, bevelEnabled: false },
            ]}
          />
          <meshBasicMaterial color="#00c8ff" toneMapped={false} />
        </mesh>
        {!textTransform.isBillboard && (
          <group
            position={textTransform.textPosition}
            rotation={textTransform.textRotation}
          >
            {label}
          </group>
        )}
      </group>
      {textTransform.isBillboard && (
        <Billboard
          position={[
            position.x + textTransform.textPosition[0],
            position.y + textTransform.textPosition[1],
            position.z + textTransform.textPosition[2],
          ]}
        >
          {label}
        </Billboard>
      )}
    </>
  )
}
